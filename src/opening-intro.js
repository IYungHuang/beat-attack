// 地球篇開場演出：地下報鏡頭＋四角色語音＋預混環境軌＋阿哲遞耳機／丟空白人事卡
// 接點：太陽系點進地球（cosmos.onClosed(bodyPicked)）後、#whoCard 人事卡之前；每個存檔自動播一次，設定頁可重看。
(function (root) {
  const BASE = 'assets/opening/';
  const PORTRAIT_BASE = 'assets/art/portraits/';
  const AUDIO_FILES = {
    linweiBlackout: BASE + 'audio/linwei-01-blackout.wav',
    linweiFlour:    BASE + 'audio/linwei-02-flour.wav',
    linweiWelcome:  BASE + 'audio/linwei-03-welcome.wav',
    azheHey:        BASE + 'audio/azhe-01-hey.wav',
    azheHeadphones: BASE + 'audio/azhe-02-headphones.wav',
    azheCard:       BASE + 'audio/azhe-03-card.wav',
    xiaomanWheat:   BASE + 'audio/xiaoman-01-wheat.wav',
    laozhouCurve:   BASE + 'audio/laozhou-01-curve.wav',
    sfxPhonesOn:    BASE + 'audio/sfx-headphones-on.mp3',
    sfxPhonesDesk:  BASE + 'audio/sfx-headphones-desk.mp3',
    envBed:         BASE + 'audio/env-bed.mp3',
  };

  class IntroSound {
    constructor(isMuted) {
      this.isMuted = isMuted || (() => false);
      this.ctx = null;
      this.master = null;
      this.limiter = null;
      this.noiseBuf = null;
      this.whiteBuf = null;
      this.buffers = {};
      this.loaded = false;
      this.ambNodes = [];
      this.ambGain = null;
      this.activeVoices = new Set();
      this.scheduled = [];
    }

    async init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.isMuted() ? 0 : 0.92;
        this.limiter = this.ctx.createDynamicsCompressor();
        this.limiter.threshold.value = -3;
        this.limiter.knee.value = 6;
        this.limiter.ratio.value = 12;
        this.limiter.attack.value = 0.003;
        this.limiter.release.value = 0.1;
        this.master.connect(this.limiter);
        this.limiter.connect(this.ctx.destination);
        this.noiseBuf = this._makeNoiseBuffer(3.0);
        this.whiteBuf = this._makeWhiteNoiseBuffer(3.0);
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      if (!this.loaded) {
        this.loaded = true;
        await this._loadAll();
      }
    }

    async _loadAll() {
      if (!this.ctx) return;
      await Promise.all(Object.entries(AUDIO_FILES).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.buffers[key] = await this.ctx.decodeAudioData(arr);
        } catch (_) {}
      }));
    }

    _makeNoiseBuffer(sec) {
      const sr = this.ctx.sampleRate, len = Math.floor(sr * sec);
      const buf = this.ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
      }
      return buf;
    }

    _makeWhiteNoiseBuffer(sec) {
      const sr = this.ctx.sampleRate, len = Math.floor(sr * sec);
      const buf = this.ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    stopAll() {
      this.scheduled.forEach(clearTimeout);
      this.scheduled = [];
      for (const v of this.activeVoices) { try { v.stop(); } catch (_) {} }
      this.activeVoices.clear();
      for (const n of this.ambNodes) {
        try { n.stop(); } catch (_) {}
        try { n.disconnect(); } catch (_) {}
      }
      this.ambNodes = [];
      this.ambGain = null;
    }

    stopVoices() {
      for (const v of this.activeVoices) { try { v.stop(); } catch (_) {} }
      this.activeVoices.clear();
    }

    startAmbience(offsetSec = 0) {
      if (!this.ctx || !this.buffers.envBed) return;
      const now = this.ctx.currentTime, buf = this.buffers.envBed;
      const startAt = Math.max(0, Math.min(buf.duration - 0.5, offsetSec || 0));
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(1.65, now + 0.6);
      gain.connect(this.master);
      this.ambGain = gain;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      src.start(now, startAt);
      this.ambNodes.push(src);
    }

    setRoomMuffle(level, ramp = 0.55) {
      if (!this.ctx || !this.ambGain) return;
      const now = this.ctx.currentTime;
      const vol = level > 0.7 ? 0.22 : level > 0.2 ? 0.55 : 1.65;
      this.ambGain.gain.setTargetAtTime(vol, now, Math.max(0.05, ramp / 3));
    }

    fadeOutAmbience(dur = 1.4) {
      if (!this.ctx || !this.ambGain) return;
      const now = this.ctx.currentTime;
      this.ambGain.gain.setTargetAtTime(0.0001, now, Math.max(0.08, dur / 3));
    }

    playPaper(mode = 'pick') {
      if (!this.ctx || !this.whiteBuf) return;
      const now = this.ctx.currentTime, isPick = mode === 'pick', dur = isPick ? 1.2 : 1.1;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf; src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isPick ? 1200 : 1750, now);
      bp.frequency.exponentialRampToValueAtTime(isPick ? 2300 : 950, now + dur);
      bp.Q.value = 1.1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(isPick ? 0.14 : 0.12, now + 0.18);
      g.gain.linearRampToValueAtTime(0.06, now + dur * 0.52);
      g.gain.linearRampToValueAtTime(isPick ? 0.11 : 0.13, now + dur * 0.78);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(bp).connect(g).connect(this.master);
      src.start(now, Math.random() * 1.2); src.stop(now + dur + 0.05);

      (isPick ? [0.12, 0.55, 0.88] : [0.08, 0.42, 0.76]).forEach(off => {
        const t = now + off, c = this.ctx.createBufferSource();
        c.buffer = this.whiteBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass'; hp.frequency.value = 3200 + Math.random() * 1200; hp.Q.value = 1.8;
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.0001, t);
        cg.gain.linearRampToValueAtTime(0.085, t + 0.02);
        cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        c.connect(hp).connect(cg).connect(this.master);
        c.start(t, Math.random() * 1.5); c.stop(t + 0.14);
      });
    }

    playScrewdriverClick(strong = false) {
      if (!this.ctx || !this.whiteBuf) return;
      const now = this.ctx.currentTime, amp = strong ? 1.0 : 0.65;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2800 + Math.random() * 1600; bp.Q.value = 2.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.24 * amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      src.connect(bp).connect(g).connect(this.master);
      src.start(now, Math.random() * 1.5); src.stop(now + 0.04);

      const ring = this.ctx.createOscillator();
      ring.type = 'triangle'; ring.frequency.value = 3600 + Math.random() * 900;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.0001, now);
      rg.gain.linearRampToValueAtTime(0.06 * amp, now + 0.002);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      ring.connect(rg).connect(this.master);
      ring.start(now); ring.stop(now + 0.028);
    }

    playScrewdriverSequence() {
      const cues = [
        [0.85, false], [1.02, true], [1.38, false],
        [2.15, true], [2.32, false], [2.52, false],
        [3.40, false], [3.58, true],
        [4.55, true], [4.75, false], [5.15, false],
      ];
      cues.forEach(([sec, strong]) => {
        this.scheduled.push(setTimeout(() => this.playScrewdriverClick(strong), sec * 1000));
      });
    }

    playToolDrop() {
      if (!this.ctx || !this.whiteBuf) return;
      const now = this.ctx.currentTime;
      const clack = (t, amp, ps = 1.0) => {
        [
          [520 * ps, 1.8, 0.38 * amp, 0.026],
          [1950 * ps, 3.2, 0.30 * amp, 0.022],
          [5200 * ps, 4.5, 0.16 * amp, 0.018],
        ].forEach(([freq, q, peak, d]) => {
          const s = this.ctx.createBufferSource(); s.buffer = this.whiteBuf;
          const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(peak, t + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          s.connect(bp).connect(g).connect(this.master);
          s.start(t, Math.random()); s.stop(t + d + 0.008);
        });
      };
      clack(now, 1.0, 1.0);
      clack(now + 0.095, 0.52, 1.12);
      clack(now + 0.19, 0.22, 0.92);
    }

    playCableRustle() {
      if (!this.ctx || !this.whiteBuf) return;
      const now = this.ctx.currentTime, dur = 1.25;
      const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(750, now);
      bp.frequency.linearRampToValueAtTime(1650, now + dur * 0.45);
      bp.frequency.linearRampToValueAtTime(680, now + dur);
      bp.Q.value = 1.3;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.22);
      g.gain.linearRampToValueAtTime(0.09, now + 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(bp).connect(g).connect(this.master);
      src.start(now, Math.random()); src.stop(now + dur + 0.05);
    }

    playHeadphonesDesk() {
      if (!this.ctx || !this.buffers.sfxPhonesDesk) return;
      const now = this.ctx.currentTime, src = this.ctx.createBufferSource();
      src.buffer = this.buffers.sfxPhonesDesk;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.62, now);
      g.gain.setValueAtTime(0.62, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      src.connect(g).connect(this.master);
      src.start(now); src.stop(now + 1.2);
    }

    playHeadphonesOn() {
      if (!this.ctx || !this.buffers.sfxPhonesOn) return;
      const now = this.ctx.currentTime, src = this.ctx.createBufferSource();
      src.buffer = this.buffers.sfxPhonesOn;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.85, now + 0.08);
      g.gain.setValueAtTime(0.85, now + 1.35);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
      src.connect(g).connect(this.master);
      src.start(now); src.stop(now + 2.45);
      this.activeVoices.add(src);
      src.onended = () => this.activeVoices.delete(src);
    }

    playCardSlide() {
      if (!this.ctx || !this.whiteBuf) return;
      const now = this.ctx.currentTime;
      const tap = this.ctx.createOscillator();
      tap.type = 'sine';
      tap.frequency.setValueAtTime(190, now + 0.06);
      tap.frequency.exponentialRampToValueAtTime(90, now + 0.11);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now + 0.06);
      tg.gain.linearRampToValueAtTime(0.16, now + 0.066);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      tap.connect(tg).connect(this.master);
      tap.start(now + 0.06); tap.stop(now + 0.13);

      const dur = 0.36, n = this.ctx.createBufferSource(); n.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now + 0.07);
      bp.frequency.exponentialRampToValueAtTime(2450, now + 0.07 + dur);
      bp.Q.value = 1.3;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.07);
      g.gain.linearRampToValueAtTime(0.16, now + 0.13);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07 + dur);
      n.connect(bp).connect(g).connect(this.master);
      n.start(now + 0.07, Math.random()); n.stop(now + 0.07 + dur + 0.04);
    }

    playVoice(key, style = 'room', onEnded = null) {
      if (!this.ctx || !this.buffers[key]) {
        if (onEnded) this.scheduled.push(setTimeout(onEnded, 3500));
        return 0;
      }
      const buf = this.buffers[key], now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const outGain = this.ctx.createGain();

      if (style === 'radio') {
        const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 360; hp.Q.value = 0.9;
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2800; lp.Q.value = 0.9;
        const pk = this.ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1650; pk.gain.value = 4.0; pk.Q.value = 1.2;
        outGain.gain.value = 0.78;
        src.connect(hp).connect(lp).connect(pk).connect(outGain);

        if (this.noiseBuf) {
          const st = this.ctx.createBufferSource(); st.buffer = this.noiseBuf; st.loop = true;
          const stBP = this.ctx.createBiquadFilter(); stBP.type = 'bandpass'; stBP.frequency.value = 1500; stBP.Q.value = 0.9;
          const stG = this.ctx.createGain();
          stG.gain.setValueAtTime(0.0001, now);
          stG.gain.linearRampToValueAtTime(0.048, now + 0.18);
          stG.gain.setValueAtTime(0.048, now + buf.duration);
          stG.gain.linearRampToValueAtTime(0.0001, now + buf.duration + 0.25);
          st.connect(stBP).connect(stG).connect(this.master);
          st.start(now, Math.random()); st.stop(now + buf.duration + 0.3);
          this.activeVoices.add(st);
          st.onended = () => this.activeVoices.delete(st);
        }
      } else if (style === 'headphones') {
        const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80;
        const low = this.ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 190; low.gain.value = 2.2;
        const pres = this.ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2800; pres.gain.value = 2.0; pres.Q.value = 0.8;
        outGain.gain.value = 0.95;
        src.connect(hp).connect(low).connect(pres).connect(outGain);
      } else if (style === 'offscreen') {
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3900;
        const dry = this.ctx.createGain(); dry.gain.value = 0.72;
        const d1 = this.ctx.createDelay(); d1.delayTime.value = 0.024;
        const d1LP = this.ctx.createBiquadFilter(); d1LP.type = 'lowpass'; d1LP.frequency.value = 1800;
        const d1G = this.ctx.createGain(); d1G.gain.value = 0.16;
        outGain.gain.value = 0.86;
        src.connect(lp); lp.connect(dry).connect(outGain); lp.connect(d1).connect(d1LP).connect(d1G).connect(outGain);
      } else if (style === 'memory') {
        const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
        const dry = this.ctx.createGain(); dry.gain.value = 0.78;
        const d1 = this.ctx.createDelay(); d1.delayTime.value = 0.055;
        const d1LP = this.ctx.createBiquadFilter(); d1LP.type = 'lowpass'; d1LP.frequency.value = 2400;
        const d1G = this.ctx.createGain(); d1G.gain.value = 0.18;
        const d2 = this.ctx.createDelay(); d2.delayTime.value = 0.125;
        const d2LP = this.ctx.createBiquadFilter(); d2LP.type = 'lowpass'; d2LP.frequency.value = 1600;
        const d2G = this.ctx.createGain(); d2G.gain.value = 0.10;
        outGain.gain.value = 0.88;
        src.connect(hp).connect(lp);
        lp.connect(dry).connect(outGain);
        lp.connect(d1).connect(d1LP).connect(d1G).connect(outGain);
        lp.connect(d2).connect(d2LP).connect(d2G).connect(outGain);
      } else if (style === 'room-muffled') {
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500;
        outGain.gain.value = 0.84;
        src.connect(lp).connect(outGain);
      } else {
        const dry = this.ctx.createGain(); dry.gain.value = 0.92;
        const d1 = this.ctx.createDelay(); d1.delayTime.value = 0.018;
        const d1LP = this.ctx.createBiquadFilter(); d1LP.type = 'lowpass'; d1LP.frequency.value = 2000;
        const d1G = this.ctx.createGain(); d1G.gain.value = 0.06;
        outGain.gain.value = 0.92;
        src.connect(dry).connect(outGain); src.connect(d1).connect(d1LP).connect(d1G).connect(outGain);
      }

      outGain.connect(this.master);
      this.activeVoices.add(src);
      src.onended = () => { this.activeVoices.delete(src); if (onEnded) onEnded(); };
      src.start(now);
      return buf.duration;
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function create(opts) {
    const host = opts.host;
    const t = opts.t || (k => k);
    const isReduced = opts.reduced || (() => false);
    const snd = new IntroSound(opts.muted);

    let open = false, raf = 0, timers = [], autoT = 0, voiceDelayT = 0, li = -1;
    let onDoneCb = null, keyHandler = null;

    const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const easeOut = x => 1 - Math.pow(1 - x, 3);
    const lerp = (a, b, x) => a + (b - a) * x;
    const mix = (A, B, k) => ({
      cx: lerp(A.cx, B.cx, k), cy: lerp(A.cy, B.cy, k),
      w: Math.exp(lerp(Math.log(A.w), Math.log(B.w), k)), r: lerp(A.r, B.r, k),
    });

    function track(start, keys) {
      return sec => {
        let cur = start;
        for (const k of keys) {
          if (sec < k.at) break;
          const p = Math.min(1, (sec - k.at) / k.dur);
          if (p < 1) return mix(cur, k.cam, (k.fn || ease)(p));
          cur = k.cam;
        }
        return cur;
      };
    }

    function cleanup() {
      timers.forEach(clearTimeout); timers = [];
      clearTimeout(autoT); clearTimeout(voiceDelayT);
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      snd.stopAll();
      if (keyHandler) { window.removeEventListener('keydown', keyHandler, true); keyHandler = null; }
      host.querySelectorAll('video').forEach(v => { try { v.pause(); v.onended = null; } catch (_) {} });
      host.hidden = true;
      host.innerHTML = '';
      open = false;
    }

    function finish(skipped) {
      if (!open) return;
      const cb = onDoneCb; onDoneCb = null;
      cleanup();
      if (cb) cb({ skipped: !!skipped });
    }

    async function start(runOpts = {}) {
      if (open) cleanup();
      open = true;
      li = -1;
      onDoneCb = runOpts.onDone || null;
      const isReplay = !!runOpts.replay;
      const reduced = !!isReduced();

      host.innerHTML = `<div class="ic-stage">
        <div class="ic-layer ic-room"><img src="${BASE}room.jpg" alt=""><img class="ic-empty" src="${BASE}room-empty.jpg" alt="">
          <video class="ic-vid ic-bench" src="${BASE}clip-bench.mp4" muted playsinline preload="auto"></video>
          <video class="ic-vid ic-phones" src="${BASE}clip-phones.mp4" muted playsinline preload="auto"></video>
          <div class="ic-mug">${esc(t('intro.mug'))}</div></div>
        <div class="ic-room-blur"></div>
        <div class="ic-layer ic-paper">
          <img class="ic-page" src="${BASE}paper-cut.webp" alt="">
          <video class="ic-sec ic-ring" src="${BASE}clip-ring.mp4" muted playsinline preload="auto"></video>
          <video class="ic-sec ic-blackout" src="${BASE}clip-blackout.mp4" muted playsinline preload="auto"></video>
          <video class="ic-sec ic-wheat" src="${BASE}clip-wheat2.mp4" muted playsinline preload="auto"></video>
          <video class="ic-sec ic-doc" src="${BASE}clip-doc.mp4" muted playsinline preload="auto"></video>
          <div class="ic-ink ic-poem">${esc(t('intro.poemFull'))}</div>
          <div class="ic-ink ic-cap ic-cap-wheat">${esc(t('intro.capWheat'))}</div>
          <div class="ic-ink ic-cap ic-cap-doc">${esc(t('intro.capDoc'))}</div>
          <div class="ic-ink ic-cap ic-cap-zhou">${esc(t('intro.capZhou'))}</div>
        </div>
        <div class="ic-dim"></div>
        <div class="ic-blank-card">
          <div class="ic-bc-hdr"><span class="ic-bc-title">${esc(t('intro.cardTitle'))}</span><span class="ic-bc-stamp">${esc(t('intro.cardStamp'))}</span></div>
          <div class="ic-bc-field"><span>${esc(t('intro.cardName'))}</span><span class="ic-bc-line"></span></div>
          <div class="ic-bc-field"><span>${esc(t('intro.cardUnit'))}</span><span class="ic-bc-line"></span></div>
          <div class="ic-bc-field"><span>${esc(t('intro.cardShift'))}</span><span class="ic-bc-line"></span></div>
          <div class="ic-bc-foot"><span>NO. 0874-＿＿</span><span>FORM M1-B</span></div>
        </div>
        <div class="ic-vn"><img class="ic-vn-portrait" src="${PORTRAIT_BASE}azhe-warm.webp" alt="${esc(t('intro.whoAzhe'))}">
          <div><div class="ic-vn-who"></div><div class="ic-vn-dir"></div><div class="ic-vn-line"></div></div>
          <div class="ic-vn-next">${esc(t('intro.next'))}</div></div>
        <div class="ic-sub"></div>
        <button type="button" id="icSkip" class="ic-skip">${esc(t(isReplay ? 'intro.close' : 'intro.skip'))}</button>
      </div>`;
      host.hidden = false;

      const q = sel => host.querySelector(sel);
      const room = q('.ic-room'), rEmpty = q('.ic-empty'), rBlur = q('.ic-room-blur');
      const paper = q('.ic-paper'), dim = q('.ic-dim'), vn = q('.ic-vn'), sub = q('.ic-sub'), bCard = q('.ic-blank-card');
      const vB = q('.ic-bench'), vP = q('.ic-phones');
      const skipBtn = q('#icSkip');
      skipBtn.onclick = () => finish(true);
      skipBtn.focus();

      const PW = 3584, PH = 4800;
      const FULL = { cx: PW / 2, cy: PH / 2, w: PH * (16 / 9) * 1.12, r: -1.2 };
      const READ = [
        { cam: { cx: 1790, cy: 900, w: 3300, r: -0.6 }, move: 2.2, hold: 6.6,
          subs: [[0.1, '', t('intro.poem1')], [2.2, '', t('intro.poem2')], [4.4, '', t('intro.poem3')]] },
        { cam: { cx: 1340, cy: 1500, w: 2700, r: 0.4 }, move: 2.0, hold: 6.0, clip: '.ic-ring',
          subs: [[3.2, '', t('intro.ringThought')]] },
        { cam: { cx: 2600, cy: 1380, w: 1900, r: 0.6 }, move: 1.8, hold: 5.5, clip: '.ic-blackout',
          sub: [t('intro.whoLinwei'), t('intro.lineBlackout')],
          voice: { key: 'linweiBlackout', style: 'radio', lead: -0.55 } },
        { cam: { cx: 1480, cy: 3050, w: 2400, r: -0.5 }, move: 2.2, hold: 9.2, clip: '.ic-wheat',
          subs: [
            [0.0, t('intro.whoXiaoman'), t('intro.lineWheat'), { key: 'xiaomanWheat', style: 'memory' }],
            [6.8, t('intro.whoLinwei'), t('intro.lineFlour'), { key: 'linweiFlour', style: 'radio' }],
          ] },
        { cam: { cx: 1900, cy: 3700, w: 2400, r: 0.3 }, move: 1.6, hold: 6.0, clip: '.ic-doc',
          sub: [t('intro.whoLaozhou'), t('intro.lineCurve')],
          voice: { key: 'laozhouCurve', style: 'memory', lead: 0.15 } },
        { cam: FULL, move: 2.2, hold: 2.6 },
      ];
      const LINES = [
        { who: t('intro.whoAzhe'), dir: t('intro.vn0Dir'), line: t('intro.vn0Line'), img: PORTRAIT_BASE + 'azhe-warm.webp',
          voice: 'azheHeadphones', vStyle: 'room', phonesDesk: true, delay: 0.45, holdAfter: 0.9 },
        { who: t('intro.whoLinweiPhones'), dir: t('intro.vn1Dir'), line: t('intro.vn1Line'), img: PORTRAIT_BASE + 'azhe.webp', radio: true, away: true,
          voice: 'linweiWelcome', vStyle: 'headphones', headphonesOn: true, delay: 1.35, holdAfter: 1.1 },
        { who: t('intro.whoAzhe'), dir: t('intro.vn2Dir'), line: t('intro.vn2Line'), img: PORTRAIT_BASE + 'azhe-warm.webp',
          voice: 'azheCard', vStyle: 'room-muffled', cardSlide: true, delay: 0.25, holdAfter: 1.2 },
      ];

      function showSub(who, text) {
        sub.innerHTML = who ? `<span class="ic-who">${esc(who)}</span>${esc(text)}` : esc(text);
        sub.classList.add('on');
      }
      const hideSub = () => sub.classList.remove('on');

      function showLine(i) {
        if (!open) return;
        li = i; clearTimeout(autoT); clearTimeout(voiceDelayT);
        snd.stopVoices();
        if (i >= LINES.length) {
          vn.classList.remove('on');
          bCard.classList.add('focus');
          snd.fadeOutAmbience(0.9);
          timers.push(setTimeout(() => finish(false), reduced ? 120 : 750));
          return;
        }
        const L = LINES[i];
        const por = q('.ic-vn-portrait');
        por.src = L.img; por.classList.toggle('away', !!L.away);
        q('.ic-vn-who').textContent = L.who;
        q('.ic-vn-dir').textContent = L.dir;
        const lineEl = q('.ic-vn-line');
        lineEl.textContent = L.line; lineEl.classList.toggle('radio', !!L.radio);

        if (L.phonesDesk) snd.playHeadphonesDesk();
        if (L.headphonesOn) { snd.playHeadphonesOn(); snd.setRoomMuffle(1.0, 0.95); }
        if (L.cardSlide) { snd.setRoomMuffle(0.45, 0.4); bCard.classList.remove('focus'); bCard.classList.add('on'); snd.playCardSlide(); }

        const adv = () => { autoT = setTimeout(() => { if (open && li === i) showLine(i + 1); }, (L.holdAfter || 1.0) * 1000); };
        if (L.voice) {
          voiceDelayT = setTimeout(() => {
            if (!open || li !== i) return;
            const dur = snd.playVoice(L.voice, L.vStyle || 'room', adv);
            if (!dur) autoT = setTimeout(() => { if (open && li === i) showLine(i + 1); }, 4200);
          }, (L.delay || 0) * 1000);
        } else {
          autoT = setTimeout(() => { if (open && li === i) showLine(i + 1); }, 4200);
        }
      }
      vn.onclick = () => { if (li >= 0) showLine(li + 1); };

      keyHandler = (e) => {
        if (!open) return;
        e.stopImmediatePropagation();
        if (e.key === 'Escape') { e.preventDefault(); finish(true); return; }
        if ((e.key === 'Enter' || e.key === ' ') && li >= 0) { e.preventDefault(); showLine(li + 1); }
      };
      window.addEventListener('keydown', keyHandler, true);

      // 預先解碼大圖＋音訊，避免 2.2s 拿起報紙時卡頓
      const readyImg = im => (im.complete ? Promise.resolve() : new Promise(r => { im.onload = r; im.onerror = r; }))
        .then(() => im.decode ? im.decode().catch(() => {}) : undefined);
      await Promise.all([
        readyImg(q('.ic-page')),
        readyImg(room.querySelector('img')),
        readyImg(rEmpty),
        snd.init(),
      ]);
      if (!open) return;

      const later = (sec, fn) => timers.push(setTimeout(() => { if (open) fn(); }, Math.max(0, sec * 1000)));
      const playClip = (sel, at, hold) => {
        const v = q(sel); if (!v) return;
        later(at, () => { v.currentTime = 0; v.play().catch(() => {}); v.classList.add('on'); });
        if (hold != null) later(at + hold, () => { v.classList.remove('on'); timers.push(setTimeout(() => { try { v.pause(); } catch (_) {} }, 900)); });
      };

      snd.startAmbience(0);
      const T_PICK = 1.6, PICK = 1.6, CLIP_DELAY = 1.0;
      let sec = T_PICK + PICK + 1.4;
      const paperKeys = [];
      for (const sh of READ) {
        const startAt = sec, settled = sec + sh.move;
        paperKeys.push({ at: startAt, cam: sh.cam, dur: sh.move });
        if (sh.clip) playClip(sh.clip, settled + CLIP_DELAY, sh.hold - CLIP_DELAY + 0.6);
        if (sh.voice) later(settled + (sh.voice.lead || 0), () => snd.playVoice(sh.voice.key, sh.voice.style));
        if (sh.sub) {
          const subAt = sh.voice ? settled + Math.min(0.2, (sh.voice.lead || 0) + 0.25) : settled + 0.2;
          const subEnd = sh.voice ? settled + sh.hold + 0.15 : settled + sh.hold - 0.3;
          later(subAt, () => showSub(sh.sub[0], sh.sub[1]));
          later(subEnd, hideSub);
        }
        if (sh.subs) sh.subs.forEach(([o, w, tx, v], idx) => {
          later(settled + o, () => showSub(w, tx));
          if (v) later(settled + o, () => snd.playVoice(v.key, v.style));
          later(sh.subs[idx + 1] ? settled + sh.subs[idx + 1][0] - 0.15 : settled + sh.hold - 0.3, hideSub);
        });
        sec = settled + sh.hold;
      }

      const tCall = sec - READ[READ.length - 1].hold + 0.6;
      later(tCall, () => { showSub(t('intro.whoAzheOff'), t('intro.lineHey')); snd.playVoice('azheHey', 'offscreen'); });
      later(tCall + 2.6, hideSub);

      const T_LOWER = sec, LOWER = 1.5, g = T_LOWER;
      later(T_LOWER, () => { rBlur.classList.remove('on'); });
      later(T_LOWER + 0.05, () => snd.playPaper('lower'));
      later(T_LOWER + LOWER + 0.1, () => {
        paper.style.transition = 'none'; paper.classList.remove('on');
        rEmpty.style.transition = 'none'; room.classList.remove('taken');
      });

      const R_DESK = { cx: 2350, cy: 3150, w: 3000, r: -1.4 };
      const R_MID = { cx: 2150, cy: 2300, w: 3500, r: -0.4 };
      const R_UP = { cx: 2250, cy: 1720, w: 3350, r: -0.6 };
      const R_HANDS = { cx: 2250, cy: 1580, w: 3050, r: 0.5 };
      const R_HANDS2 = { cx: 2180, cy: 1640, w: 3100, r: 0.2 };
      const R_MUG = { cx: 1720, cy: 1830, w: 3250, r: -0.1 };
      const R_OFFER = { cx: 2150, cy: 1720, w: 3580, r: 0.2 };

      const roomTrack = track(R_DESK, [
        { at: T_PICK, cam: R_MID, dur: PICK },
        { at: g, cam: R_UP, dur: LOWER, fn: easeOut },
        { at: g + 1.7, cam: R_HANDS, dur: 0.9, fn: easeOut },
        { at: g + 2.6, cam: R_HANDS2, dur: 0.6 },
        { at: g + 3.9, cam: R_MUG, dur: 1.6 },
        { at: g + 6.5 + 4.0, cam: R_OFFER, dur: 1.6 },
      ]);
      const paperTrack = track(FULL, paperKeys);

      const BENCH_FROM = 3.5, BENCH_LEN = 10.0, tPhones = g + (BENCH_LEN - BENCH_FROM), PHONES_HOLD = 8.0;
      vB.currentTime = BENCH_FROM; vP.currentTime = 0;
      later(g, () => { vB.play().catch(() => {}); vB.classList.add('on'); snd.playScrewdriverSequence(); });
      vB.onended = () => {
        if (!open) return;
        let dropDone = false, cableDone = false;
        vP.style.transition = 'none'; vP.classList.add('on'); vP.play().catch(() => {});
        const chk = (_, m) => {
          if (!open) return;
          if (!dropDone && m.mediaTime >= 1.30) { dropDone = true; snd.playToolDrop(); }
          if (!cableDone && m.mediaTime >= 2.85) { cableDone = true; snd.playCableRustle(); }
          if (m.mediaTime >= PHONES_HOLD) vP.pause();
          else if (vP.requestVideoFrameCallback) vP.requestVideoFrameCallback(chk);
        };
        if (vP.requestVideoFrameCallback) {
          vP.requestVideoFrameCallback((n, m) => { vB.style.transition = 'none'; vB.classList.remove('on'); chk(n, m); });
        } else {
          vB.style.transition = 'none'; vB.classList.remove('on');
          timers.push(setTimeout(() => { if (open) snd.playToolDrop(); }, 1300));
          timers.push(setTimeout(() => { if (open) snd.playCableRustle(); }, 2850));
          timers.push(setTimeout(() => { try { vP.pause(); } catch (_) {} }, PHONES_HOLD * 1000));
        }
      };
      later(tPhones + PHONES_HOLD, () => { dim.classList.add('on'); vn.classList.add('on'); showLine(0); });

      later(T_PICK, () => rBlur.classList.add('on'));
      later(T_PICK + 0.08, () => snd.playPaper('pick'));
      later(T_PICK + PICK * 0.4, () => { paper.classList.add('on'); room.classList.add('taken'); });

      const liftAt = tt => tt < T_PICK ? 1 : tt < T_PICK + PICK ? 1 - ease((tt - T_PICK) / PICK) : 0;
      const dropAt = tt => tt < T_LOWER ? 0 : Math.min(1, ease((tt - T_LOWER) / LOWER));

      function place(el, c, now, lift = 0, drop = 0, cover = false) {
        const vw = innerWidth, vh = innerHeight, s = now / 1000;
        const dx = reduced ? 0 : Math.sin(s * 0.53) * c.w * 0.0028 + Math.sin(s * 1.31) * c.w * 0.0011;
        const dy = reduced ? 0 : Math.cos(s * 0.41) * c.w * 0.0022 + Math.sin(s * 0.27) * c.w * 0.0012;
        const scale = cover ? Math.max(vw / c.w, vh / (c.w * 9 / 16)) : vw / c.w;
        el.style.transform =
          `translate(${vw / 2}px, ${vh / 2 + lift * vh * 0.62 + drop * vh * 1.25}px)` +
          ` rotateX(${lift * 62 + drop * 28}deg) rotate(${c.r + lift * 4 - drop * 3}deg)` +
          ` scale(${scale * (1 - lift * 0.22)}) translate(${-(c.cx + dx)}px, ${-(c.cy + dy)}px)`;
      }

      const t0 = performance.now();
      const tick = now => {
        if (!open) return;
        const tt = (now - t0) / 1000;
        place(room, roomTrack(tt), now, 0, 0, true);
        place(paper, paperTrack(tt), now, liftAt(tt), dropAt(tt));
        if (li < LINES.length) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    return {
      open: start,
      close: () => finish(true),
      isOpen: () => open,
    };
  }

  root.BA = root.BA || {};
  root.BA.openingIntro = { create };
})(typeof globalThis !== 'undefined' ? globalThis : window);
