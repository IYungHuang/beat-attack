// 開場鏡頭試作：輕量音效與語音濾波模組（Web Audio API）
// 設計原則：
// - 所有環境音與擬音壓輕，絕不蓋過畫面與語音。
// - 語音由乾淨人聲 WAV 解碼，再依情境套不同濾波（收音機／對面桌／耳機貼耳）。
(() => {
  const AUDIO_FILES = {
    linweiBlackout: 'audio/linwei-01-blackout.wav',
    linweiFlour:    'audio/linwei-02-flour.wav?v=2',
    linweiWelcome:  'audio/linwei-03-welcome.wav',
    azheHey:        'audio/azhe-01-hey.wav',
    azheHeadphones: 'audio/azhe-02-headphones.wav',
    azheCard:       'audio/azhe-03-card.wav',
    xiaomanWheat:   'audio/xiaoman-01-wheat.wav',
    laozhouCurve:   'audio/laozhou-01-curve.wav',
    sfxPhonesOn:    'audio/sfx-headphones-on.mp3',
    sfxPhonesDesk:  'audio/sfx-headphones-desk.mp3',
    envBed:         'audio/env-bed.mp3?v=1',
  };

  class OpeningSound {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;    // 粉紅化溫潤底噪（房間空氣感用）
      this.whiteBuf = null;    // 純白雜訊（金屬喀喀、紙張折響、卡片摩擦等中高頻擬音用）
      this.buffers = {};
      this.loaded = false;
      this.muted = false;

      // 持續底噪節點
      this.ambNodes = [];
      this.ambFilter = null;
      this.ambGain = null;

      // 目前播出的語音（切換對話或重播時可立即中斷）
      this.activeVoices = new Set();
      this.scheduled = [];
    }

    async init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.92;
        // 安全限幅器，防止任何尖峰造成破音或系統音訊裝置異常靜音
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
        await this.ctx.resume();
      }
      if (!this.loaded) {
        await this._loadAll();
        this.loaded = true;
      }
    }

    async _loadAll() {
      const entries = Object.entries(AUDIO_FILES);
      await Promise.all(entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          this.buffers[key] = await this.ctx.decodeAudioData(arr);
        } catch (err) {
          console.warn('[OpeningSound] 載入失敗:', url, err);
        }
      }));
    }

    getDuration(key, fallback = 3.0) {
      return this.buffers[key] ? this.buffers[key].duration : fallback;
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.04);
      }
    }

    // 停止所有正在播的聲音與底噪（重播時呼叫）
    stopAll() {
      this.scheduled.forEach(id => clearTimeout(id));
      this.scheduled = [];
      for (const v of this.activeVoices) {
        try { v.stop(); } catch (_) {}
      }
      this.activeVoices.clear();
      for (const n of this.ambNodes) {
        try { n.stop(); } catch (_) {}
        try { n.disconnect(); } catch (_) {}
      }
      this.ambNodes = [];
      this.ambFilter = null;
      this.ambGain = null;
    }

    stopVoices() {
      for (const v of this.activeVoices) {
        try { v.stop(); } catch (_) {}
      }
      this.activeVoices.clear();
    }

    _makeNoiseBuffer(sec) {
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * sec);
      const buf = this.ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      // 略偏溫潤的雜訊（混一點粉紅化）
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
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * sec);
      const buf = this.ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    _makeSoftClipCurve(amount = 14) {
      const n = 512, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
      }
      return curve;
    }

    // ── 1. 工作室與走廊環境音（單一預混立體聲軌 env-bed.mp3 → 單一 GainNode，零濾波器爆音風險）
    startAmbience(offsetSec = 0) {
      if (!this.ctx) return;
      this.stopAll();
      if (!this.buffers.envBed) return;
      const now = this.ctx.currentTime;
      const buf = this.buffers.envBed;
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

    // 戴上耳機時房間與走廊環境音柔和降下去
    setRoomMuffle(level, ramp = 0.55) {
      if (!this.ctx || !this.ambGain) return;
      const now = this.ctx.currentTime;
      const vol = level > 0.7 ? 0.22 : level > 0.2 ? 0.55 : 1.65;
      const tau = Math.max(0.05, ramp / 3);
      this.ambGain.gain.setTargetAtTime(vol, now, tau);
    }

    fadeOutAmbience(dur = 1.6) {
      if (!this.ctx || !this.ambGain) return;
      const now = this.ctx.currentTime;
      this.ambGain.gain.cancelScheduledValues(now);
      this.ambGain.gain.setValueAtTime(this.ambGain.gain.value, now);
      this.ambGain.gain.linearRampToValueAtTime(0.0001, now + dur);
    }

    // ── 2. 報紙沙沙聲（拿起／放下）
    playPaper(mode = 'pick') {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const isPick = mode === 'pick';
      const dur = isPick ? 1.2 : 1.1;

      // 主紙面摩擦（白雜訊過中頻帶通，紙感清楚）
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      src.loop = true;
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
      src.start(now, Math.random() * 1.2);
      src.stop(now + dur + 0.05);

      // 紙角折響（3 個脆短脈衝）
      const crinkles = isPick ? [0.12, 0.55, 0.88] : [0.08, 0.42, 0.76];
      crinkles.forEach(off => {
        const t = now + off;
        const c = this.ctx.createBufferSource();
        c.buffer = this.whiteBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 3200 + Math.random() * 1200;
        hp.Q.value = 1.8;
        const cg = this.ctx.createGain();
        cg.gain.setValueAtTime(0.0001, t);
        cg.gain.linearRampToValueAtTime(0.085, t + 0.02);
        cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        c.connect(hp).connect(cg).connect(this.master);
        c.start(t, Math.random() * 1.5);
        c.stop(t + 0.14);
      });
    }

    // ── 3. 螺絲起子細碎喀喀聲（動作一：轉螺絲起子期間）
    playScrewdriverClick(strong = false) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const amp = strong ? 1.0 : 0.65;

      // 棘輪／螺牙脆響（白雜訊窄帶通）
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2800 + Math.random() * 1600;
      bp.Q.value = 2.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.24 * amp, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      src.connect(bp).connect(g).connect(this.master);
      src.start(now, Math.random() * 1.5);
      src.stop(now + 0.04);

      // 極短金屬刃口共振（讓耳朵明確辨識是金屬工具而非純雜訊）
      const ring = this.ctx.createOscillator();
      ring.type = 'triangle';
      ring.frequency.value = 3600 + Math.random() * 900;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(0.0001, now);
      rg.gain.linearRampToValueAtTime(0.06 * amp, now + 0.002);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      ring.connect(rg).connect(this.master);
      ring.start(now);
      ring.stop(now + 0.028);
    }

    playScrewdriverSequence() {
      // 在動作一 6.5 秒內安排輕微不規則的轉動喀喀聲
      const cues = [
        [0.85, false], [1.02, true], [1.38, false],
        [2.15, true],  [2.32, false], [2.52, false],
        [3.40, false], [3.58, true],
        [4.55, true],  [4.75, false], [5.15, false],
      ];
      for (const [sec, strong] of cues) {
        this.scheduled.push(setTimeout(() => this.playScrewdriverClick(strong), sec * 1000));
      }
    }

    // ── 4. 起子輕放在木桌上（乾燥木頭輕敲＋塑膠柄輕碰＋極細金屬桿滾動，無電子音）
    playToolDrop() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const clack = (t, amp, pitchScale = 1.0) => {
        // 木桌乾敲（短促中低頻雜訊脈衝，18ms）
        const w = this.ctx.createBufferSource();
        w.buffer = this.whiteBuf;
        const wBP = this.ctx.createBiquadFilter();
        wBP.type = 'bandpass'; wBP.frequency.value = 520 * pitchScale; wBP.Q.value = 1.8;
        const wG = this.ctx.createGain();
        wG.gain.setValueAtTime(0.0001, t);
        wG.gain.linearRampToValueAtTime(0.38 * amp, t + 0.002);
        wG.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
        w.connect(wBP).connect(wG).connect(this.master);
        w.start(t, Math.random());
        w.stop(t + 0.032);

        // 塑膠握柄碰桌（中頻乾脆「喀」，15ms）
        const p = this.ctx.createBufferSource();
        p.buffer = this.whiteBuf;
        const pBP = this.ctx.createBiquadFilter();
        pBP.type = 'bandpass'; pBP.frequency.value = 1950 * pitchScale; pBP.Q.value = 3.2;
        const pG = this.ctx.createGain();
        pG.gain.setValueAtTime(0.0001, t);
        pG.gain.linearRampToValueAtTime(0.30 * amp, t + 0.002);
        pG.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
        p.connect(pBP).connect(pG).connect(this.master);
        p.start(t, Math.random());
        p.stop(t + 0.028);

        // 金屬桿細微輕敲（高頻短促雜訊，12ms）
        const m = this.ctx.createBufferSource();
        m.buffer = this.whiteBuf;
        const mBP = this.ctx.createBiquadFilter();
        mBP.type = 'bandpass'; mBP.frequency.value = 5200 * pitchScale; mBP.Q.value = 4.5;
        const mG = this.ctx.createGain();
        mG.gain.setValueAtTime(0.0001, t);
        mG.gain.linearRampToValueAtTime(0.16 * amp, t + 0.0015);
        mG.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
        m.connect(mBP).connect(mG).connect(this.master);
        m.start(t, Math.random());
        m.stop(t + 0.024);
      };
      // 第一下：握柄與金屬桿落桌；95ms 後輕彈一下；190ms 後微滾定住
      clack(now, 1.0, 1.0);
      clack(now + 0.095, 0.52, 1.12);
      clack(now + 0.19, 0.22, 0.92);
    }

    // ── 5. 耳機線與耳機拿起的摩擦聲（拿耳機遞過來）
    playCableRustle() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dur = 1.25;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteBuf;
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
      src.start(now, Math.random());
      src.stop(now + dur + 0.05);

      // 捲線塑膠輕輕拉直的一聲微脆響
      const c = this.ctx.createBufferSource();
      c.buffer = this.whiteBuf;
      const cBP = this.ctx.createBiquadFilter();
      cBP.type = 'bandpass'; cBP.frequency.value = 2600; cBP.Q.value = 2.6;
      const cG = this.ctx.createGain();
      cG.gain.setValueAtTime(0.0001, now + 0.35);
      cG.gain.linearRampToValueAtTime(0.08, now + 0.39);
      cG.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      c.connect(cBP).connect(cG).connect(this.master);
      c.start(now + 0.35, Math.random());
      c.stop(now + 0.55);
    }

    // ── 6. 戴上耳機：真實耳機戴上擬音（sfx-headphones-on.mp3），前段清楚、1.6s 後柔和收掉接林微貼耳
    playHeadphonesOn() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.buffers.sfxPhonesOn) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.sfxPhonesOn;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.85, now + 0.08);
        g.gain.setValueAtTime(0.85, now + 1.35);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
        src.connect(g).connect(this.master);
        src.start(now);
        src.stop(now + 2.45);
        this.activeVoices.add(src);
        src.onended = () => this.activeVoices.delete(src);
        return;
      }
      // 備援合成（若未載入音檔）
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(102, now);
      o.frequency.exponentialRampToValueAtTime(44, now + 0.16);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.0001, now);
      og.gain.linearRampToValueAtTime(0.26, now + 0.025);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      o.connect(og).connect(this.master);
      o.start(now);
      o.stop(now + 0.24);
    }

    // ── 6b. 把耳機推／放上桌面（真實音檔 sfx-headphones-desk.mp3）
    playHeadphonesDesk() {
      if (!this.ctx || !this.buffers.sfxPhonesDesk) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.sfxPhonesDesk;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.62, now);
      g.gain.setValueAtTime(0.62, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      src.connect(g).connect(this.master);
      src.start(now);
      src.stop(now + 1.2);
    }

    // ── 7b. 遠方環境事件（全部接進 ambFilter；改用固定低通＋純線性音量／聲像平移，杜絕濾波器爆音）
    playPassingChatter(dur = 9.0, dir = 1, peakGain = 0.65, startOffset = 0) {
      if (!this.ctx || !this.ambFilter || !this.buffers.ambPeople2) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.ambPeople2;
      src.loop = true;

      const distLP = this.ctx.createBiquadFilter();
      distLP.type = 'lowpass';
      distLP.frequency.value = 1450;

      const envG = this.ctx.createGain();
      envG.gain.setValueAtTime(0, now);
      envG.gain.linearRampToValueAtTime(peakGain, now + dur * 0.45);
      envG.gain.linearRampToValueAtTime(peakGain * 0.85, now + dur * 0.62);
      envG.gain.linearRampToValueAtTime(0, now + dur);

      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.setValueAtTime(-0.85 * dir, now);
        pan.pan.linearRampToValueAtTime(0.85 * dir, now + dur);
        src.connect(distLP).connect(envG).connect(pan).connect(this.ambFilter);
      } else {
        src.connect(distLP).connect(envG).connect(this.ambFilter);
      }
      src.start(now, startOffset % this.buffers.ambPeople2.duration);
      src.stop(now + dur + 0.05);
      this.ambNodes.push(src);
    }

    // 播放單一真實門音效樣本（固定隔牆低通＋左右定位，走 ambFilter）
    _playHallSample(key, { panVal = -0.6, lpFreq = 1400, gain = 0.28, delay = 0 } = {}) {
      if (!this.ctx || !this.ambFilter || !this.buffers[key]) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers[key];

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = lpFreq;
      const g = this.ctx.createGain();
      g.gain.value = gain;

      const out = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      if (out) {
        out.pan.value = panVal;
        src.connect(lp).connect(g).connect(out).connect(this.ambFilter);
      } else {
        src.connect(lp).connect(g).connect(this.ambFilter);
      }
      src.start(t);
      this.ambNodes.push(src);
    }

    // 走廊門互動段落：可選先敲門 → 開門 → 關門
    playHallwayDoorSequence({ withKnock = true, panVal = -0.62, gain = 0.30 } = {}) {
      if (withKnock) {
        this._playHallSample('sfxDoorKnock', { panVal, lpFreq: 1350, gain: gain * 0.88, delay: 0.0 });
        this._playHallSample('sfxDoorOpen',  { panVal, lpFreq: 1550, gain: gain,        delay: 2.35 });
        this._playHallSample('sfxDoorClose', { panVal, lpFreq: 1250, gain: gain * 0.95, delay: 4.15 });
      } else {
        this._playHallSample('sfxDoorOpen',  { panVal, lpFreq: 1200, gain: gain,        delay: 0.0 });
        this._playHallSample('sfxDoorClose', { panVal, lpFreq: 1050, gain: gain * 0.9,  delay: 1.85 });
      }
    }

    // 極遠方夜街警笛（隔著街區緩慢飄過，清楚但不刺耳）
    playDistantSiren(dur = 7.2) {
      if (!this.ctx || !this.ambFilter) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.linearRampToValueAtTime(840, now + 1.6);
      osc.frequency.linearRampToValueAtTime(560, now + 3.4);
      osc.frequency.linearRampToValueAtTime(810, now + 5.1);
      osc.frequency.linearRampToValueAtTime(540, now + dur);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1150;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 2.2);
      g.gain.linearRampToValueAtTime(0.072, now + 4.8);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.setValueAtTime(0.75, now);
        pan.pan.linearRampToValueAtTime(-0.55, now + dur);
        osc.connect(lp).connect(g).connect(pan).connect(this.ambFilter);
      } else {
        osc.connect(lp).connect(g).connect(this.ambFilter);
      }
      osc.start(now);
      osc.stop(now + dur + 0.1);
    }

    // 隔牆透來的模糊音樂低頻脈動（含 110–220 Hz 泛音，筆電喇叭也聽得到）
    playDistantMusicBed(dur = 10.0) {
      if (!this.ctx || !this.ambFilter) return;
      const now = this.ctx.currentTime;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 340;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 1.8);
      env.gain.setValueAtTime(0.28, now + dur - 2.0);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      lp.connect(env).connect(this.ambFilter);

      const beat = 60 / 92;
      const notes = [110, 110, 130.8, 98];
      for (let i = 0; i * beat < dur - 0.4; i++) {
        const t = now + i * beat;
        const o = this.ctx.createOscillator();
        o.type = 'triangle';
        const f = notes[i % notes.length];
        o.frequency.setValueAtTime(f * 1.12, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
        const og = this.ctx.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(i % 2 === 0 ? 0.65 : 0.38, t + 0.015);
        og.gain.exponentialRampToValueAtTime(0.0001, t + beat * 0.72);
        o.connect(og).connect(lp);
        o.start(t);
        o.stop(t + beat * 0.78);
      }
    }

    // ── 7. 推／丟人事卡滑過桌面
    playCardSlide() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // 卡片輕落桌面的一下紙卡輕拍
      const tap = this.ctx.createOscillator();
      tap.type = 'sine';
      tap.frequency.setValueAtTime(190, now + 0.06);
      tap.frequency.exponentialRampToValueAtTime(90, now + 0.11);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now + 0.06);
      tg.gain.linearRampToValueAtTime(0.16, now + 0.066);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      tap.connect(tg).connect(this.master);
      tap.start(now + 0.06);
      tap.stop(now + 0.13);

      // 卡片滑過木桌的「刷」聲
      const dur = 0.36;
      const n = this.ctx.createBufferSource();
      n.buffer = this.whiteBuf;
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
      n.start(now + 0.07, Math.random());
      n.stop(now + 0.07 + dur + 0.04);
    }

    // ── 8. 播放語音（依 style 套濾波器鏈）
    // style: 'radio' | 'headphones' | 'offscreen' | 'room' | 'room-muffled'
    playVoice(key, style = 'room', onEnded = null) {
      if (!this.ctx || !this.buffers[key]) {
        if (onEnded) this.scheduled.push(setTimeout(onEnded, 3500));
        return 0;
      }
      const buf = this.buffers[key];
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const outGain = this.ctx.createGain();
      let endNode = outGain;

      if (style === 'radio') {
        // 收音機：純濾波帶通 360–2800 Hz ＋ 中頻強調（不用 WaveShaper oversample 避免跨瀏覽器雜音）＋ 極輕底噪床
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 360; hp.Q.value = 0.9;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 2800; lp.Q.value = 0.9;
        const pk = this.ctx.createBiquadFilter();
        pk.type = 'peaking'; pk.frequency.value = 1650; pk.gain.value = 4.0; pk.Q.value = 1.2;

        outGain.gain.value = 0.78;
        src.connect(hp).connect(lp).connect(pk).connect(outGain);

        // 同步起一段很輕的收音機電流沙沙底噪
        const st = this.ctx.createBufferSource();
        st.buffer = this.noiseBuf;
        st.loop = true;
        const stG = this.ctx.createGain();
        stG.gain.setValueAtTime(0.0001, now);
        stG.gain.linearRampToValueAtTime(0.048, now + 0.18);
        stG.gain.setValueAtTime(0.048, now + buf.duration);
        stG.gain.linearRampToValueAtTime(0.0001, now + buf.duration + 0.25);
        const stBP = this.ctx.createBiquadFilter();
        stBP.type = 'bandpass'; stBP.frequency.value = 1500; stBP.Q.value = 0.9;
        st.connect(stBP).connect(stG).connect(this.master);
        st.start(now, Math.random());
        st.stop(now + buf.duration + 0.3);
        this.activeVoices.add(st);
        st.onended = () => this.activeVoices.delete(st);
      } else if (style === 'headphones') {
        // 耳機貼耳：乾淨清楚、低中頻微暖、人聲臨場感拉近
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 80;
        const low = this.ctx.createBiquadFilter();
        low.type = 'lowshelf'; low.frequency.value = 190; low.gain.value = 2.2;
        const pres = this.ctx.createBiquadFilter();
        pres.type = 'peaking'; pres.frequency.value = 2800; pres.gain.value = 2.0; pres.Q.value = 0.8;
        outGain.gain.value = 0.95;
        src.connect(hp).connect(low).connect(pres).connect(outGain);
      } else if (style === 'offscreen') {
        // 畫面外（對面桌邊）：略降高頻＋極短地下室空間反射
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 3900;
        const dry = this.ctx.createGain(); dry.gain.value = 0.72;
        const d1 = this.ctx.createDelay(); d1.delayTime.value = 0.024;
        const d1LP = this.ctx.createBiquadFilter(); d1LP.type = 'lowpass'; d1LP.frequency.value = 1800;
        const d1G = this.ctx.createGain(); d1G.gain.value = 0.16;
        const d2 = this.ctx.createDelay(); d2.delayTime.value = 0.052;
        const d2LP = this.ctx.createBiquadFilter(); d2LP.type = 'lowpass'; d2LP.frequency.value = 1200;
        const d2G = this.ctx.createGain(); d2G.gain.value = 0.08;

        outGain.gain.value = 0.86;
        src.connect(lp);
        lp.connect(dry).connect(outGain);
        lp.connect(d1).connect(d1LP).connect(d1G).connect(outGain);
        lp.connect(d2).connect(d2LP).connect(d2G).connect(outGain);
      } else if (style === 'memory') {
        // 讀報時浮現的人物回音／受訪記憶感：柔和溫潤＋淡淡尾韻，跟收音機明顯區隔
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 140;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 5200;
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
        // 你戴著耳機聽阿哲講話（稍微悶一點但完全聽得清楚）
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 2500;
        outGain.gain.value = 0.84;
        src.connect(lp).connect(outGain);
      } else {
        // 正常對面桌講話
        const dry = this.ctx.createGain(); dry.gain.value = 0.92;
        const d1 = this.ctx.createDelay(); d1.delayTime.value = 0.018;
        const d1LP = this.ctx.createBiquadFilter(); d1LP.type = 'lowpass'; d1LP.frequency.value = 2000;
        const d1G = this.ctx.createGain(); d1G.gain.value = 0.06;
        outGain.gain.value = 0.92;
        src.connect(dry).connect(outGain);
        src.connect(d1).connect(d1LP).connect(d1G).connect(outGain);
      }

      endNode.connect(this.master);
      this.activeVoices.add(src);
      src.onended = () => {
        this.activeVoices.delete(src);
        if (onEnded) onEnded();
      };
      src.start(now);
      return buf.duration;
    }
  }

  window.OpeningSound = OpeningSound;
})();
