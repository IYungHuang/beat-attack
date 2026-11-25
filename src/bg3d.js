// Beat Attack v0.5 — WebGL 3D 賽博龐克夜城背景渲染引擎 (Three.js)
// 美術方向：雨夜高密度城市、強烈大氣透視（近黑剪影 → 遠景霧化淡色）、單一主視覺巨幅看板。
// 組成：天空漸層＋地平線城市光暈、4 層實心剪影天際線（逐層大氣染色）、層間飄移霧霾、
// 主視覺看板 (ShaderMaterial：掃描線/RGB 分離/偶發故障)、兩側巨構（暗底＋群聚亮窗遮罩）、
// 中日文直式／橫式店招（含故障閃爍與熄燈）、全息投影 (菲涅耳邊光 Shader)、探照燈無人機、
// 光束內增亮雨絲、前景電纜與逃生梯剪影、暗角與髒污。
// 實戰對局 (in-game) 狀態下隱藏大樓與干擾物件，並關閉 three.js 地格（保留 CSS #floor），避免雙重網格。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  function createBg3D(canvas, opts) {
    if (!root.THREE) {
      console.warn('[BG3D] THREE.js not found, skipping 3D background.');
      return null;
    }
    const THREE = root.THREE;
    opts = opts || {};

    let width = canvas.clientWidth || window.innerWidth || 1280;
    let height = canvas.clientHeight || window.innerHeight || 800;
    // 行動裝置 / 小螢幕：即使是 high 畫質也只保留 1 片霧霾平面並關閉逐窗閃爍
    // 看整個螢幕的短邊，不看當下視窗：只判斷一次，桌機窄視窗載入後放大不能還是手機版（W26d）
    const isMobile = (Math.min(window.screen.width, window.screen.height) < 700) || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

    // 1. 渲染器
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    // 2. 場景與相機
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 1, 2500);
    camera.position.set(0, 15, 120);
    camera.lookAt(0, 15, -450);
    scene.add(camera); // 相機子物件（暗角/髒污層）需要相機在場景中

    // 2.1 後處理管線 (UnrealBloomPass + OutputPass)；Bloom 只在 neon 主題啟用
    let composer = null;
    let bloomPass = null;
    if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass && THREE.OutputPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloomPass = new THREE.UnrealBloomPass(
          new THREE.Vector2(width, height),
          opts.theme === 'neon' ? 0.85 : 0.0,
          0.55,
          0.6
        );
        composer.addPass(bloomPass);
        composer.addPass(new THREE.OutputPass());
      } catch (err) {
        console.warn('[BG3D] Postprocessing setup failed, fallback to renderer:', err);
        composer = null;
      }
    }

    // 3. 主題色票、畫質與霧氣
    let curTheme = opts.theme === 'dystopia' ? 'dystopia' : (opts.theme || 'neon');
    let quality = opts.quality === 'low' ? 'low' : 'high';

    // 每個主題只用少量色：天空 / 霧霾 / 地平線光暈 / 窗光雙色 / 招牌強調色
    const PAL = {
      neon: {
        skyTop: '#03020a', skyMid: '#0d0920', skyHorizon: '#33204f', haze: '#46406f', glow: '#ff4f9a', glow2: '#5b3fd0',
        sil: '#040309', winA: '#ffc98a', winB: '#7fe6ff', mist: '#3fa9c8',
        // gavin 原版窗光配色與比例：青 45% / 暖黃 33% / 洋紅 22%
        win: [['#00f0ff', 0.45], ['#ffe066', 0.33], ['#ff00aa', 0.22]], accent: '#ff2e88', accent2: '#27e3ff', warm: '#ffe3c0',
        signs: ['#ff3b7a', '#3ef0ff', '#ffd59a', '#ff7a3d'], fog: 0x33355c, rain: 0xbfdcff, beam: 0x7fe6ff,
      },
      dystopia: {
        skyTop: '#040302', skyMid: '#120d08', skyHorizon: '#3f2d16', haze: '#574630', glow: '#ff9638', glow2: '#a8471a',
        sil: '#060504', winA: '#f2b824', winB: '#e6dcc3', mist: '#b88a4a',
        // gavin 原版：琥珀 65% / 橘紅 23% / 米白 12%
        win: [['#f2b824', 0.65], ['#ff4a24', 0.23], ['#e6dcc3', 0.12]], accent: '#ff4a24', accent2: '#f2b824', warm: '#fff0c8',
        signs: ['#ff4a24', '#f2b824', '#e6dcc3', '#ff7a2a'], fog: 0x3a3020, rain: 0xe6dcc3, beam: 0xf2b824,
      },
    };
    function pal(theme) { return PAL[theme === 'dystopia' ? 'dystopia' : 'neon']; }
    function pickWin(P, r) {
      let acc = 0;
      for (let i = 0; i < P.win.length; i++) { acc += P.win[i][1]; if (r < acc) return P.win[i][0]; }
      return P.win[P.win.length - 1][0];
    }

    const CJK_FONT = "'Noto Sans CJK TC','Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif";

    // 霧氣只作用於 3D 物件（大樓/飛車），顏色與遠景霧霾一致 → 越遠越融入霧中
    const fogNeon = new THREE.FogExp2(PAL.neon.fog, 0.0019);
    const fogDystopia = new THREE.FogExp2(PAL.dystopia.fog, 0.0021);
    scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

    // 環境光壓低：近景大樓應接近純黑剪影，只靠窗光與招牌點亮
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.7);
    dirLight.position.set(60, 140, -100);
    scene.add(dirLight);

    // 可重現的偽亂數 (mulberry32)：版面不規則但每次載入一致
    function mkRng(seed) {
      let a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function mkTex(cv) {
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }
    function setTexImage(tex, cv) {
      tex.image = cv;
      tex.needsUpdate = true;
    }
    // 主題快取的圖用：每張圖配一個固定的 Source，顯示卡上各留一份，換回看過的主題時不重傳（每次切主題 30 多張，約 40～80 ms）。
    // three 的快取鍵只看貼圖參數，同一個 Texture 換 Source 時要清掉鍵，它才會綁到該 Source 自己的那份；舊的那份保留不釋放
    const texSources = new WeakMap();
    function setTexCached(tex, img) {
      if (!img || !THREE.Source || !renderer.properties) { setTexImage(tex, img); return; }
      let src = texSources.get(img);
      if (!src) { src = new THREE.Source(img); texSources.set(img, src); }
      if (tex.source === src) return;
      tex.source = src; tex.version++;
      const pr = renderer.properties.get(tex); if (pr) pr.__cacheKey = undefined;
    }
    function hexA(hex, a) {
      const n = parseInt(hex.slice(1), 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    function mixHex(h1, h2, t) {
      const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
      const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
      const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
      const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
      return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
    }

    // 共用 GLSL 雜訊函式 (value noise / fbm)
    const NOISE_GLSL = [
      'float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
      'float vnoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y); }',
      'float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return v; }',
      'float hash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }',
      'float vnoise3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);',
      '  float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y);',
      '  float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y);',
      '  return mix(a, b, u.z); }',
    ].join('\n');
    const OUT_GLSL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
    const UV_VERT = [
      'varying vec2 vUv;',
      'varying vec3 vWorld;',
      'void main() {',
      '  vUv = uv;',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorld = wp.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}',
    ].join('\n');

    // ======================================================================
    // 4. 程序式貼圖 (Offscreen Canvas, Zero-Asset)
    // ======================================================================

    // 4.0 中日文招牌字串（原創店名；不使用任何真實品牌）
    const SIGN_WORDS_V = ['拉麵', '質屋', '二十四小時營業', '診所', '當舖', '居酒屋', '網咖', '按摩', '藥局', '麻雀', '旅館', 'カラオケ', '喫茶', '牙科', '理髮', '酒場'];
    const SIGN_WORDS_H = ['拉麵 龍吉', '居酒屋 鳥吉', '網咖 24H', '當舖', 'カラオケ 夜歌', '診所', '質屋 金丸', '二十四小時營業'];

    // 4.1 實心剪影天際線繪製器：不規則寬高/間距、退縮樓頂、水塔、天線、斜屋頂，
    //     黑色剪影（由層 Shader 依深度染上大氣色）＋只畫「亮」的窗（群聚、15–25% 點亮）。
    function drawSkyline(ctx, o) {
      const rng = mkRng(o.seed);
      const s = o.fs;
      const P = o.palette;
      const blds = [];
      let x = -30;
      while (x < o.W + 30) {
        const w = o.minW + rng() * (o.maxW - o.minW);
        const hr = o.heightAt((x + w / 2) / o.W);
        const h = hr[0] + Math.pow(rng(), 1.4) * (hr[1] - hr[0]);
        blds.push({ x: Math.round(x), w: Math.round(w), h: h, top: Math.round(o.groundY - h) });
        x += w * (0.7 + rng() * 0.5) + (rng() < 0.22 ? rng() * o.maxW * 0.35 : 0);
      }
      (o.extra || []).forEach((b) => blds.push(Object.assign({ top: Math.round(o.groundY - b.h) }, b)));
      const leds = [];

      blds.forEach((b) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(b.x, b.top, b.w, o.H - b.top);
        let roofY = b.top, roofX = b.x, roofW = b.w;
        const r = rng();
        if (b.crown) {
          // 主視覺塔：兩段退縮冠頂
          ctx.fillRect(b.x + b.w * 0.12, b.top - 18 * s, b.w * 0.76, 18 * s + 1);
          ctx.fillRect(b.x + b.w * 0.3, b.top - 34 * s, b.w * 0.4, 16 * s + 1);
          roofY = b.top - 34 * s; roofX = b.x + b.w * 0.3; roofW = b.w * 0.4;
        } else if (r < 0.34 && b.w > 18 * s) {
          const sw = b.w * (0.45 + rng() * 0.35), sh = (6 + rng() * 26) * s, sx = b.x + (b.w - sw) * rng();
          ctx.fillRect(sx, b.top - sh, sw, sh + 1);
          roofY = b.top - sh; roofX = sx; roofW = sw;
          if (rng() < 0.4) {
            const sw2 = sw * (0.35 + rng() * 0.35), sh2 = (5 + rng() * 18) * s, sx2 = sx + (sw - sw2) * rng();
            ctx.fillRect(sx2, roofY - sh2, sw2, sh2 + 1);
            roofY -= sh2; roofX = sx2; roofW = sw2;
          }
        } else if (r < 0.44) {
          const leftHigh = rng() < 0.5;
          ctx.beginPath();
          ctx.moveTo(b.x, b.top + 1);
          ctx.lineTo(b.x + b.w, b.top + 1);
          ctx.lineTo(leftHigh ? b.x : b.x + b.w, b.top - b.w * (0.15 + rng() * 0.25));
          ctx.closePath();
          ctx.fill();
        } else if (r < 0.48 && b.h > o.groundY * 0.4) {
          ctx.beginPath();
          ctx.moveTo(b.x + b.w * 0.3, b.top + 1);
          ctx.lineTo(b.x + b.w * 0.7, b.top + 1);
          ctx.lineTo(b.x + b.w * 0.5, b.top - b.w * 1.1);
          ctx.closePath();
          ctx.fill();
        }
        // 水塔（木桶＋支腳＋錐頂）
        if (rng() < 0.24 && roofW > 14 * s) {
          const tw = (5 + rng() * 5) * s, th = tw * 1.15, tx = roofX + 2 * s + rng() * Math.max(0, roofW - tw - 4 * s), legH = 4 * s;
          ctx.fillRect(tx + 0.8 * s, roofY - legH, Math.max(1, 1.1 * s), legH + 1);
          ctx.fillRect(tx + tw - 1.9 * s, roofY - legH, Math.max(1, 1.1 * s), legH + 1);
          ctx.fillRect(tx, roofY - legH - th, tw, th);
          ctx.beginPath();
          ctx.moveTo(tx - 0.6 * s, roofY - legH - th + 0.5);
          ctx.lineTo(tx + tw / 2, roofY - legH - th - tw * 0.45);
          ctx.lineTo(tx + tw + 0.6 * s, roofY - legH - th + 0.5);
          ctx.closePath();
          ctx.fill();
        }
        // 樓頂機房 / 冷氣箱
        const nb = Math.floor(rng() * 3);
        for (let k = 0; k < nb; k++) {
          const bw = (3 + rng() * 8) * s, bh = (2 + rng() * 6) * s;
          ctx.fillRect(roofX + rng() * Math.max(0, roofW - bw), roofY - bh, bw, bh + 1);
        }
        // 天線（部分加橫桿；頂端掛航空警示燈）
        if (rng() < o.antRate) {
          const ah = (10 + rng() * 42) * s, ax = roofX + roofW * (0.15 + rng() * 0.7);
          ctx.fillRect(ax, roofY - ah, Math.max(1, 0.9 * s), ah + 1);
          if (rng() < 0.45) ctx.fillRect(ax - 3 * s, roofY - ah * 0.62, 6 * s + 1, Math.max(1, 0.7 * s));
          if (rng() < 0.7) leds.push([ax, roofY - ah]);
        }

        // 亮窗：以「樓層帶 × 欄群」為單位決定是否有人，群聚而非均勻雜湊
        const W = o.win;
        const cols = Math.floor((b.w - W.pad * 2) / W.cw);
        const rows = Math.floor((Math.min(b.h, o.groundY) - W.pad - W.ch) / W.ch);
        let rr = 0;
        while (rr < rows) {
          const band = 2 + Math.floor(rng() * 4);
          const floorLit = rng() < 0.05;
          let cc = 0;
          while (cc < cols) {
            const grp = 2 + Math.floor(rng() * 3);
            const occupied = rng() < W.occ;
            const p = floorLit ? 0.85 : (occupied ? 0.72 : 0.06);
            const col = pickWin(P, rng());
            for (let r2 = rr; r2 < Math.min(rows, rr + band); r2++) {
              for (let c2 = cc; c2 < Math.min(cols, cc + grp); c2++) {
                if (rng() < p) {
                  ctx.fillStyle = hexA(col, (0.45 + rng() * 0.55).toFixed(2));
                  ctx.fillRect(b.x + W.pad + c2 * W.cw, b.top + W.pad + r2 * W.ch, W.cw - W.gap, W.ch - W.gap);
                }
              }
            }
            cc += grp;
          }
          rr += band;
        }

        // 畫在牆面上的直式店招
        if (o.signs && b.h > o.signs.px * 4 && rng() < o.signs.rate) {
          const word = o.signs.words[Math.floor(rng() * o.signs.words.length)];
          const chars = Array.from(word);
          const fpx = o.signs.px;
          const sw = fpx * 1.35, sh = chars.length * fpx * 1.08 + fpx * 0.5;
          const sx = b.x + (rng() < 0.5 ? 2 : b.w - sw - 2);
          const sy = b.top + Math.min(b.h * 0.5, 6 + rng() * b.h * 0.35);
          const sc = P.signs[Math.floor(rng() * P.signs.length)];
          const dead = rng() < 0.18;
          ctx.fillStyle = '#000';
          ctx.fillRect(sx - 1, sy - 1, sw + 2, sh + 2);
          ctx.strokeStyle = hexA(sc, dead ? 0.15 : 0.75);
          ctx.lineWidth = Math.max(1, fpx * 0.08);
          ctx.strokeRect(sx + 1.5, sy + 1.5, sw - 3, sh - 3);
          ctx.font = '900 ' + fpx + 'px ' + CJK_FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.save();
          if (!dead) { ctx.shadowColor = sc; ctx.shadowBlur = fpx * 0.6; }
          chars.forEach((ch, ci) => {
            const off = dead || (rng() < 0.08);
            ctx.fillStyle = off ? hexA(sc, 0.16) : mixHex(sc, '#ffffff', 0.35);
            ctx.fillText(ch, sx + sw / 2, sy + fpx * 0.78 + ci * fpx * 1.08);
          });
          ctx.restore();
          ctx.textAlign = 'start';
          ctx.textBaseline = 'alphabetic';
        }
      });

      // 遠景航空警示燈（純紅像素，層 Shader 會偵測並緩慢閃爍）
      ctx.fillStyle = P.ledHex || '#ff2010';
      leds.forEach((l) => ctx.fillRect(Math.round(l[0] - 1), Math.round(l[1] - 2), Math.max(2, Math.round(s * 1.6)), Math.max(2, Math.round(s * 1.6))));
      return blds;
    }

    // 主視覺看板座標（世界座標）。位於消失點附近略偏右，構圖不對稱
    const HERO = { x: 72, y: 96, z: -688, w: 128, h: 176 };

    // 4.2 四層繪景剪影：L1 最遠 → L4 最近。中央保留街道峽谷，讓主視覺看板可見
    // W25：L2～L4 原本在 z -700／-520／-380，正好在兩側巨構流動的路線上（繞回點 z -580），大樓會「穿過」背景層。
    //      改放到 -720／-650／-600（巨構之後），並以鏡頭（z 120、高 15）為中心等比例放大 pw／ph／y，畫面上的大小與位置不變。
    const LAYER_DEFS = [
      { z: -900, y: 175, pw: 2000, ph: 700, W: 2048, H: 768, groundY: 640, seed: 11, minW: 14, maxW: 44, fs: 0.75, antRate: 0.34,
        win: { cw: 4, ch: 5, gap: 2, pad: 2, occ: 0.26 },
        heightAt: (u) => { const k = 0.5 + 0.5 * Math.sin(u * 9.0 + 1.3) * Math.sin(u * 3.1); return [50 + 60 * k, 150 + 120 * k]; },
        extra: [{ x: 540, w: 52, h: 392 }, { x: 1590, w: 40, h: 300 }, { x: 1180, w: 34, h: 262 }],
        haze: 0.8, bottom: 0.2, gain: 0.55, desat: 0.55 },
      { z: -720, y: 148.2, pw: 1639, ph: 594, W: 2048, H: 768, groundY: 660, seed: 23, minW: 44, maxW: 118, fs: 1.1, antRate: 0.3,
        win: { cw: 7, ch: 8, gap: 3, pad: 4, occ: 0.42 },
        heightAt: (u) => (u < 0.47 ? [190, 430] : (u < 0.62 ? [120, 260] : [140, 340])),
        extra: [{ x: 1000, w: 232, h: 384, crown: true }],
        haze: 0.58, bottom: 0.3, gain: 0.95, desat: 0.3 },
      { z: -650, y: 135.3, pw: 1564, ph: 577.5, W: 2048, H: 512, groundY: 443, seed: 37, minW: 60, maxW: 150, fs: 1.5, antRate: 0.25,
        win: { cw: 9, ch: 11, gap: 4, pad: 5, occ: 0.46 },
        heightAt: (u) => (u > 0.44 && u < 0.65 ? [22, 62] : (u <= 0.44 ? [190, 395] : [130, 300])),
        signs: { words: SIGN_WORDS_V, px: 15, rate: 0.38 },
        haze: 0.34, bottom: 0.34, gain: 1.15, desat: 0.12 },
      { z: -600, y: 115.8, pw: 1584, ph: 576, W: 2048, H: 512, groundY: 441, seed: 53, minW: 80, maxW: 190, fs: 2.0, antRate: 0.2,
        win: { cw: 12, ch: 14, gap: 5, pad: 6, occ: 0.44 },
        heightAt: (u) => (u > 0.38 && u < 0.69 ? [6, 26] : (u <= 0.38 ? [260, 430] : [170, 330])),
        signs: { words: SIGN_WORDS_V, px: 24, rate: 0.45 },
        haze: 0.14, bottom: 0.3, gain: 1.25, desat: 0.0 },
    ];

    function generateLayerCanvas(idx, theme) {
      const L = LAYER_DEFS[idx];
      const cv = document.createElement('canvas');
      cv.width = L.W; cv.height = L.H;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, L.W, L.H);
      const P = Object.assign({}, pal(theme));
      drawSkyline(ctx, {
        W: L.W, H: L.H, groundY: L.groundY, seed: L.seed + (theme === 'dystopia' ? 0 : 0),
        minW: L.minW, maxW: L.maxW, fs: L.fs, antRate: L.antRate, win: L.win, heightAt: L.heightAt,
        extra: L.extra, signs: L.signs, palette: P,
      });
      return cv;
    }

    // 4.3 主視覺巨幅看板（唯一的高亮焦點，直式海報）
    function generateHeroCanvas(theme, noHead) { // noHead：W25 街景模式由 3D 半身像站在看板前，背景不畫平面頭像
      const P = pal(theme);
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 704;
      const ctx = cv.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 0, 704);
      if (theme === 'dystopia') {
        bg.addColorStop(0, '#2a1606'); bg.addColorStop(0.55, '#6b2f0c'); bg.addColorStop(1, '#170b04');
      } else {
        bg.addColorStop(0, '#12062e'); bg.addColorStop(0.55, '#5a0f5e'); bg.addColorStop(1, '#0a0420');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 704);
      // 巨大光環（落日 / 瞳孔）
      const ring = ctx.createRadialGradient(270, 300, 40, 270, 300, 230);
      ring.addColorStop(0, hexA(P.warm, 0.95));
      ring.addColorStop(0.45, hexA(P.accent, 0.85));
      ring.addColorStop(0.75, hexA(P.accent, 0.18));
      ring.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ring;
      ctx.fillRect(0, 40, 512, 520);
      // 水平切割條紋（像老式霓虹海報）
      ctx.fillStyle = theme === 'dystopia' ? '#2a1606' : '#12062e';
      for (let i = 0; i < 6; i++) ctx.fillRect(0, 360 + i * 22, 512, 4 + i * 2);
      // 女性側臉剪影 + 邊緣光
      if (!noHead) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(120, 704);
      ctx.lineTo(132, 500);
      ctx.bezierCurveTo(70, 430, 92, 250, 200, 205);
      ctx.bezierCurveTo(272, 176, 330, 214, 342, 268);
      ctx.lineTo(346, 300);
      ctx.lineTo(372, 342);
      ctx.lineTo(352, 354);
      ctx.lineTo(358, 372);
      ctx.lineTo(348, 382);
      ctx.lineTo(356, 396);
      ctx.lineTo(340, 412);
      ctx.bezierCurveTo(338, 440, 320, 462, 290, 470);
      ctx.lineTo(300, 704);
      ctx.closePath();
      ctx.fillStyle = '#07030a';
      ctx.fill();
      ctx.shadowColor = P.accent2;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = mixHex(P.accent2, '#ffffff', 0.3);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      }
      // 直書標題
      ctx.save();
      ctx.font = '900 62px ' + CJK_FONT;
      ctx.textAlign = 'center';
      ctx.shadowColor = P.accent;
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffffff';
      Array.from('夢見る機械').forEach((ch, i) => ctx.fillText(ch, 448, 112 + i * 74));
      ctx.restore();
      ctx.fillStyle = hexA(P.warm, 0.92);
      ctx.font = 'bold 26px ' + CJK_FONT;
      ctx.fillText('新港第九頻道・今夜首播', 34, 600);
      ctx.fillStyle = hexA(P.accent2, 0.85);
      ctx.font = 'bold 18px monospace';
      ctx.fillText('DREAM MACHINE  //  CH.9', 34, 640);
      ctx.strokeStyle = hexA(P.warm, 0.5);
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 500, 692);
      return cv;
    }

    // 4.4 側面廣告看板池（8 款；左側只用 0–3，右側只用 4–7 → 左右同時間絕不重複）
    function generateBillboardCanvas(theme, designIdx) {
      const P = pal(theme);
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#06060c';
      ctx.fillRect(0, 0, 512, 512);
      const color = P.accent2, accent = P.accent, white = P.warm;
      const F = (w, px) => w + ' ' + px + 'px ' + CJK_FONT;
      ctx.strokeStyle = hexA(color, 0.6);
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, 492, 492);

      switch (designIdx % 8) {
        case 0: { // 新港市 AR 頻道（藝伎頭像）
          ctx.fillStyle = theme === 'dystopia' ? '#e6dcc3' : '#f0f3ff';
          ctx.beginPath();
          ctx.moveTo(256, 120);
          ctx.quadraticCurveTo(340, 160, 320, 290);
          ctx.quadraticCurveTo(310, 370, 256, 410);
          ctx.quadraticCurveTo(202, 370, 192, 290);
          ctx.quadraticCurveTo(172, 160, 256, 120);
          ctx.fill();
          ctx.fillStyle = '#0a0a0f';
          ctx.beginPath();
          ctx.ellipse(256, 120, 95, 50, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ff2a44';
          ctx.beginPath();
          ctx.arc(256, 200, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#111';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(215, 260); ctx.quadraticCurveTo(230, 250, 245, 265);
          ctx.moveTo(295, 260); ctx.quadraticCurveTo(280, 250, 265, 265);
          ctx.stroke();
          ctx.fillStyle = '#ff1a3c';
          ctx.beginPath();
          ctx.moveTo(256, 330); ctx.lineTo(266, 342); ctx.lineTo(256, 348); ctx.lineTo(246, 342);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = color;
          ctx.font = F('900', 34);
          ctx.fillText('新港市・AR 頻道', 120, 468);
          break;
        }
        case 1: { // 夜光拉麵
          ctx.fillStyle = accent;
          ctx.font = F('900', 64);
          ctx.fillText('夜光拉麵', 128, 100);
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(256, 270, 120, 0, Math.PI);
          ctx.stroke();
          ctx.fillStyle = theme === 'dystopia' ? '#2a1a08' : '#220833';
          ctx.fill();
          ctx.strokeStyle = white;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(170, 190); ctx.lineTo(360, 160);
          ctx.moveTo(170, 205); ctx.lineTo(360, 185);
          ctx.stroke();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          for (let s = 0; s < 3; s++) {
            ctx.beginPath();
            const sx = 210 + s * 45;
            ctx.moveTo(sx, 240);
            ctx.quadraticCurveTo(sx - 15, 200, sx, 170);
            ctx.quadraticCurveTo(sx + 15, 140, sx, 120);
            ctx.stroke();
          }
          ctx.fillStyle = white;
          ctx.font = F('bold', 30);
          ctx.fillText('濃厚豚骨・深夜營業', 118, 455);
          break;
        }
        case 2: { // 霓虹汽水
          ctx.fillStyle = accent;
          ctx.fillRect(80, 50, 352, 80);
          ctx.fillStyle = '#ffffff';
          ctx.font = F('900', 56);
          ctx.fillText('霓虹汽水', 144, 110);
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.strokeRect(185, 160, 142, 230);
          ctx.fillStyle = theme === 'dystopia' ? '#331c0a' : '#140828';
          ctx.fillRect(185, 160, 142, 230);
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.moveTo(185, 230);
          ctx.bezierCurveTo(230, 250, 280, 210, 327, 230);
          ctx.lineTo(327, 390); ctx.lineTo(185, 390);
          ctx.fill();
          ctx.fillStyle = color;
          for (let b = 0; b < 12; b++) {
            ctx.beginPath();
            ctx.arc(205 + ((b * 37) % 100), 180 + ((b * 47) % 180), 3 + (b % 4), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = color;
          ctx.font = F('bold', 28);
          ctx.fillText('冰鎮一口・醒到天亮', 125, 455);
          break;
        }
        case 3: { // 音撃要塞（本作）
          ctx.save();
          ctx.translate(256, 210);
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.strokeRect(-90, -90, 180, 180);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2;
          ctx.rotate(Math.PI / 4);
          ctx.strokeRect(-80, -80, 160, 160);
          ctx.restore();
          ctx.fillStyle = white;
          ctx.font = F('900', 48);
          ctx.fillText('音撃要塞', 160, 228);
          ctx.fillStyle = color;
          ctx.font = F('bold', 30);
          ctx.fillText('節拍心臟病', 180, 370);
          ctx.fillStyle = accent;
          ctx.font = F('bold', 22);
          ctx.fillText('街機版・全國連線對戰', 150, 420);
          break;
        }
        case 4: { // 超絶電脳（義體診所）
          ctx.fillStyle = color;
          ctx.font = F('900', 68);
          ['超', '絶', '電', '脳'].forEach((c, i) => ctx.fillText(c, 100, 140 + i * 100));
          ctx.strokeStyle = accent;
          ctx.lineWidth = 3;
          ctx.strokeRect(220, 70, 240, 370);
          ctx.fillStyle = hexA(accent, 0.15);
          ctx.fillRect(220, 70, 240, 370);
          ctx.fillStyle = accent;
          ctx.font = F('900', 34);
          ctx.fillText('義體保養', 270, 150);
          ctx.fillStyle = white;
          ctx.font = F('bold', 24);
          ctx.fillText('神經同步檢查', 268, 230);
          ctx.fillText('健保特約', 290, 290);
          ctx.fillText('二樓診所', 290, 350);
          break;
        }
        case 5: { // 居酒屋 鳥吉（清酒）
          ctx.fillStyle = theme === 'dystopia' ? '#2a1206' : '#1c0618';
          ctx.fillRect(14, 14, 484, 484);
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(256, 190, 110, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = F('900', 96);
          ctx.fillText('鳥吉', 160, 225);
          ctx.fillStyle = white;
          ctx.font = F('900', 46);
          ctx.fillText('居酒屋', 186, 380);
          ctx.fillStyle = color;
          ctx.font = F('bold', 26);
          ctx.fillText('串燒・清酒・營業至凌晨', 104, 445);
          break;
        }
        case 6: { // 夜行唱片行
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(256, 210, 130, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = theme === 'dystopia' ? '#44351a' : '#2a1a44';
          ctx.lineWidth = 1.5;
          for (let r = 50; r < 125; r += 14) {
            ctx.beginPath();
            ctx.arc(256, 210, r, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(256, 210, 40, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = white;
          ctx.font = F('900', 40);
          ctx.fillText('夜行唱片行', 156, 395);
          ctx.fillStyle = color;
          ctx.font = 'bold 18px monospace';
          ctx.fillText('NIGHTLINE RECORDS', 162, 435);
          break;
        }
        default: { // 視界義眼
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(256, 200, 110, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(126, 200); ctx.lineTo(386, 200);
          ctx.moveTo(256, 70); ctx.lineTo(256, 330);
          ctx.stroke();
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(256, 200, 35, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = white;
          ctx.font = F('900', 44);
          ctx.fillText('視界義眼', 168, 385);
          ctx.fillStyle = color;
          ctx.font = F('bold', 24);
          ctx.fillText('看見更清晰的明天', 160, 435);
          break;
        }
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      for (let y = 10; y < 500; y += 4) ctx.fillRect(10, y, 492, 2);
      return cv;
    }

    // 4.5 全息投影專用圖樣（灰階線稿，由 Shader 上色；與看板圖樣完全不同）
    function generateHoloCanvas(idx, textOnly) { // textOnly：W25 錦鯉、膠囊改成 3D 小物時，面板只留文字
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3;
      if (idx % 3 === 0 && textOnly) {
        ctx.font = '900 46px ' + CJK_FONT;
        ctx.textAlign = 'center';
        ctx.fillText('錦鯉', 128, 228);
      } else if (idx % 3 === 2 && textOnly) {
        ctx.font = '900 44px ' + CJK_FONT;
        ctx.textAlign = 'center';
        ctx.fillText('安眠', 128, 214);
        ctx.font = 'bold 14px ' + CJK_FONT;
        ctx.fillText('一夜好眠・藥局有售', 128, 242);
      } else if (idx % 3 === 0) { // 錦鯉
        ctx.beginPath();
        ctx.ellipse(118, 128, 70, 30, -0.15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(186, 116); ctx.lineTo(236, 84); ctx.lineTo(222, 128); ctx.lineTo(238, 170); ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(110, 100); ctx.quadraticCurveTo(128, 64, 150, 96);
        ctx.moveTo(100, 156); ctx.quadraticCurveTo(110, 186, 134, 160);
        ctx.stroke();
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(88 + i * 16, 128, 9, -1.2, 1.2); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(66, 120, 4, 0, Math.PI * 2); ctx.fill();
        ctx.font = '900 30px ' + CJK_FONT;
        ctx.fillText('錦鯉', 92, 232);
      } else if (idx % 3 === 1) { // 夢字環
        ctx.beginPath(); ctx.arc(128, 120, 92, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(128, 120, 76, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2, r1 = 92, r2 = i % 3 === 0 ? 104 : 98;
          ctx.beginPath(); ctx.moveTo(128 + Math.cos(a) * r1, 120 + Math.sin(a) * r1); ctx.lineTo(128 + Math.cos(a) * r2, 120 + Math.sin(a) * r2); ctx.stroke();
        }
        ctx.font = '900 92px ' + CJK_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('夢', 128, 124);
        ctx.font = 'bold 16px monospace';
        ctx.fillText('YUME-NET', 128, 238);
      } else { // 安眠膠囊
        ctx.save();
        ctx.translate(128, 112);
        ctx.rotate(-0.5);
        ctx.beginPath();
        ctx.moveTo(-60, -26); ctx.lineTo(60, -26); ctx.arc(60, 0, 26, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-60, 26); ctx.arc(-60, 0, 26, Math.PI / 2, Math.PI * 1.5);
        ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 26); ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.fillRect(-60, -26, 60, 52);
        ctx.restore();
        ctx.font = '900 44px ' + CJK_FONT;
        ctx.textAlign = 'center';
        ctx.fillText('安眠', 128, 214);
        ctx.font = 'bold 14px ' + CJK_FONT;
        ctx.fillText('一夜好眠・藥局有售', 128, 242);
      }
      return cv;
    }

    // 4.6 中日文店招（直式 / 橫式；部分字燈管故障熄滅）
    function generateSignCanvas(word, vertical, colorHex, deadIdx) {
      const chars = Array.from(word);
      const cv = document.createElement('canvas');
      const fpx = 64;
      if (vertical) { cv.width = 96; cv.height = 36 + chars.length * 72; }
      else {
        const m = document.createElement('canvas').getContext('2d');
        m.font = '900 ' + fpx + 'px ' + CJK_FONT;
        cv.width = Math.ceil(m.measureText(word).width + 64); cv.height = 104;
      }
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#0b090d';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.save();
      ctx.shadowColor = colorHex;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(7, 7, cv.width - 14, cv.height - 14);
      ctx.restore();
      ctx.font = '900 ' + fpx + 'px ' + CJK_FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const core = mixHex(colorHex, '#ffffff', 0.45);
      const drawCh = (ch, x, y, off) => {
        ctx.save();
        if (off) { ctx.fillStyle = hexA(colorHex, 0.14); }
        else { ctx.shadowColor = colorHex; ctx.shadowBlur = 18; ctx.fillStyle = core; }
        ctx.fillText(ch, x, y);
        ctx.restore();
      };
      if (vertical) chars.forEach((ch, i) => drawCh(ch, 48, 54 + i * 72, i === deadIdx));
      else if (deadIdx >= 0) {
        // 橫式：逐字排版，單字熄滅
        let x = 32;
        ctx.textAlign = 'left';
        chars.forEach((ch, i) => { drawCh(ch, x, 54, i === deadIdx); x += ctx.measureText(ch).width; });
      } else drawCh(word, cv.width / 2, 54, false);
      return cv;
    }
    const SIGN_SPECS_V = SIGN_WORDS_V.map((w, i) => ({ word: w, vertical: true, col: i % 4, dead: (i % 5 === 3) ? Math.min(1, Array.from(w).length - 1) : -1 }));
    const SIGN_SPECS_H = SIGN_WORDS_H.map((w, i) => ({ word: w, vertical: false, col: (i + 1) % 4, dead: (i % 4 === 2) ? 0 : -1 }));

    // 4.7 圓柱塔環形跑馬燈（中文為主，降低科技英文填充字）
    function generateMarqueeCanvas(theme) {
      const P = pal(theme);
      const cv = document.createElement('canvas');
      cv.width = 1024; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#06060a';
      ctx.fillRect(0, 0, 1024, 256);
      ctx.fillStyle = mixHex(P.accent, '#000000', 0.35);
      ctx.fillRect(0, 8, 1024, 70);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px ' + CJK_FONT;
      ctx.fillText('新港電器 ◆ 二十四小時營業 ◆ 夜市美食街 ◆ 網咖 ◆', 12, 60);
      ctx.fillStyle = hexA(P.warm, 0.75);
      ctx.font = 'bold 34px ' + CJK_FONT;
      ctx.fillText('本日特價　當舖收購　居酒屋二樓　診所三樓　旅館休息', 16, 140);
      ctx.fillStyle = mixHex(P.accent2, '#000000', 0.4);
      ctx.fillRect(0, 182, 1024, 64);
      ctx.fillStyle = '#0a0a0f';
      ctx.font = '900 36px ' + CJK_FONT;
      ctx.fillText('音撃要塞 ◆ 節拍心臟病 ◆ 新港市 ◆ 音撃要塞 ◆', 12, 228);
      return cv;
    }

    // 4.8 大樓立面：暗色底圖 + 只含亮窗的自發光遮罩（群聚、約 20% 點亮、雙色）
    const WIN_COLS = 12, WIN_ROWS = 36;
    function generateFacade(theme, seed) {
      const P = pal(theme);
      const rng = mkRng(seed);
      const base = document.createElement('canvas');
      const mask = document.createElement('canvas');
      base.width = mask.width = 256; base.height = mask.height = 512;
      const b = base.getContext('2d'), m = mask.getContext('2d');
      b.fillStyle = '#1a1c27';
      b.fillRect(0, 0, 256, 512);
      m.fillStyle = '#000';
      m.fillRect(0, 0, 256, 512);
      const w = 256 / WIN_COLS, h = 512 / WIN_ROWS;
      // 樓板線與雨痕污漬
      for (let r = 0; r < WIN_ROWS; r++) { b.fillStyle = '#202027'; b.fillRect(0, r * h, 256, 1.5); }
      for (let i = 0; i < 26; i++) {
        const x = rng() * 256, len = 40 + rng() * 260;
        const g = b.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = g;
        b.fillRect(x, rng() * 200, 2 + rng() * 6, len);
      }
      let lit = 0;
      let r = 0;
      while (r < WIN_ROWS) {
        const band = 2 + Math.floor(rng() * 4);
        const floorLit = rng() < 0.08;
        let c = 0;
        while (c < WIN_COLS) {
          const grp = 3 + Math.floor(rng() * 2);
          const occupied = rng() < 0.5;
          const p = floorLit ? 0.85 : (occupied ? 0.78 : 0.1);
          const col = pickWin(P, rng());
          for (let r2 = r; r2 < Math.min(WIN_ROWS, r + band); r2++) {
            for (let c2 = c; c2 < Math.min(WIN_COLS, c + grp); c2++) {
              const x = c2 * w + 3, y = r2 * h + 3;
              b.fillStyle = '#0c0d11';
              b.fillRect(x, y, w - 6, h - 5);
              if (rng() < p) {
                lit++;
                m.fillStyle = hexA(col, (0.8 + rng() * 0.2).toFixed(2));
                m.fillRect(x, y, w - 6, h - 5);
                // 半拉窗簾
                if (rng() < 0.1) { m.fillStyle = 'rgba(0,0,0,0.6)'; m.fillRect(x, y, w - 6, (h - 5) * (0.3 + rng() * 0.5)); }
              }
            }
          }
          c += grp;
        }
        r += band;
      }
      return { base: base, mask: mask, litRatio: lit / (WIN_COLS * WIN_ROWS) };
    }

    // 4.9 3D 透視地表方格網（僅主選單使用）
    function generateGridCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#05030a';
      ctx.fillRect(0, 0, 256, 256);
      const color = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, 256, 256);
      ctx.fillStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.1)' : 'rgba(0,240,255,0.1)';
      ctx.fillRect(0, 0, 256, 256);
      return cv;
    }

    // 4.10 濕滑地表倒影長光帶
    function generateGroundReflectionCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 256, 512);
      const isDyst = theme === 'dystopia';
      const c1 = isDyst ? [255, 74, 36] : [255, 0, 170];
      const c2 = isDyst ? [242, 184, 36] : [0, 240, 255];

      function renderStreak(cx, halfW, colorRGB, peakA) {
        const temp = document.createElement('canvas');
        temp.width = halfW * 2; temp.height = 512;
        const tCtx = temp.getContext('2d');
        const vG = tCtx.createLinearGradient(0, 0, 0, 512);
        vG.addColorStop(0, `rgba(${colorRGB[0]},${colorRGB[1]},${colorRGB[2]},0)`);
        vG.addColorStop(0.12, `rgba(${colorRGB[0]},${colorRGB[1]},${colorRGB[2]},${peakA})`);
        vG.addColorStop(0.4, `rgba(${colorRGB[0]},${colorRGB[1]},${colorRGB[2]},${peakA * 0.75})`);
        vG.addColorStop(0.85, `rgba(${colorRGB[0]},${colorRGB[1]},${colorRGB[2]},${peakA * 0.25})`);
        vG.addColorStop(1, `rgba(${colorRGB[0]},${colorRGB[1]},${colorRGB[2]},0)`);
        tCtx.fillStyle = vG;
        tCtx.fillRect(0, 0, halfW * 2, 512);

        // 水平柔邊羽化（消除硬邊鋸齒）
        tCtx.globalCompositeOperation = 'destination-in';
        const hG = tCtx.createLinearGradient(0, 0, halfW * 2, 0);
        hG.addColorStop(0, 'rgba(0,0,0,0)');
        hG.addColorStop(0.3, 'rgba(0,0,0,0.65)');
        hG.addColorStop(0.5, 'rgba(0,0,0,1)');
        hG.addColorStop(0.7, 'rgba(0,0,0,0.65)');
        hG.addColorStop(1, 'rgba(0,0,0,0)');
        tCtx.fillStyle = hG;
        tCtx.fillRect(0, 0, halfW * 2, 512);

        ctx.drawImage(temp, cx - halfW, 0);
      }

      renderStreak(75, 70, c1, 0.65);
      renderStreak(180, 65, c2, 0.55);
      renderStreak(130, 40, isDyst ? [255, 120, 50] : [160, 60, 255], 0.28);
      return cv;
    }

    // 4.11 無人機地面探照燈光斑
    function generateSpotlightDecalCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 120);
      const col = theme === 'dystopia' ? '242,184,36' : '0,240,255';
      grad.addColorStop(0, `rgba(${col},0.85)`);
      grad.addColorStop(0.35, `rgba(${col},0.45)`);
      grad.addColorStop(0.75, `rgba(${col},0.12)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      return cv;
    }

    // 4.12 前景剪影：垂墜電纜 + 右側逃生梯（不對稱構圖，近景最暗）
    function generateForegroundCanvas(theme) {
      const P = pal(theme);
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 868;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 2048, 868);
      const ink = '#020203';
      const rim = hexA(P.glow, 0.18);
      const cable = (x0, y0, x1, y1, sag, lw) => {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + sag, x1, y1);
        ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x0, y0 + lw * 0.45);
        ctx.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + sag + lw * 0.45, x1, y1 + lw * 0.45);
        ctx.strokeStyle = rim; ctx.lineWidth = 1; ctx.stroke();
      };
      cable(-40, 70, 1640, 40, 190, 6);
      cable(-40, 120, 1640, 96, 150, 4);
      cable(-40, 30, 1100, -20, 260, 3);
      cable(300, -10, 1640, 150, 120, 3.5);
      cable(-40, 190, 820, -30, 120, 2.5);
      // 垂下的斷線與小燈籠
      ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(700, 215); ctx.bezierCurveTo(710, 270, 690, 310, 705, 340); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(560, 226); ctx.lineTo(560, 262); ctx.stroke();
      ctx.fillStyle = ink;
      ctx.fillRect(546, 262, 28, 40);
      ctx.fillStyle = hexA(P.accent, 0.35);
      ctx.fillRect(550, 268, 20, 28);
      // 逃生梯（世界 x ≈ 60–76）＋右側牆面
      ctx.fillStyle = ink;
      const L = 1590, R = 1700;
      ctx.fillRect(L, -10, 6, 640);
      ctx.fillRect(R, -10, 6, 640);
      ctx.fillRect(1760, -10, 400, 900);
      for (let k = 0; k < 4; k++) {
        const py = 60 + k * 150;
        ctx.fillRect(L - 10, py, R - L + 70, 7);           // 平台
        ctx.fillRect(L - 10, py - 34, R - L + 70, 3);      // 欄杆扶手
        for (let bx = L - 10; bx < R + 60; bx += 14) ctx.fillRect(bx, py - 34, 2, 34);
        // 樓梯斜段
        ctx.save();
        ctx.translate(k % 2 ? L + 6 : R, py + 7);
        ctx.rotate(k % 2 ? 1.0 : Math.PI - 1.0);
        ctx.fillRect(0, -3, 150, 5);
        for (let st = 16; st < 150; st += 16) ctx.fillRect(st, -10, 3, 10);
        ctx.restore();
      }
      // 冷氣室外機
      ctx.fillRect(1712, 300, 46, 34);
      ctx.fillRect(1706, 520, 52, 36);
      return cv;
    }

    // ======================================================================
    // 5. 創建 3D 物件群
    // ======================================================================
    const flickerAllowed = () => quality !== 'low' && !isMobile;

    // 5.0 天空：漸層 + 地平線城市光害 + 被城市燈光從下方照亮的低雲
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
        uGlow: { value: new THREE.Color() }, uGlow2: { value: new THREE.Color() }, uTime: { value: 0 }, uClouds: { value: 1 },
        uDim: { value: 1 },
      },
      vertexShader: UV_VERT,
      fragmentShader: [
        'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uGlow2;',
        'uniform float uTime; uniform float uClouds; uniform float uDim;',
        'varying vec2 vUv; varying vec3 vWorld;',
        NOISE_GLSL,
        'void main() {',
        '  float h = (vWorld.y + 60.0) / 900.0;',
        '  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.32, h));',
        '  col = mix(col, uTop, smoothstep(0.28, 0.95, h));',
        '  float gx = 0.7 + 0.3 * vnoise(vec2(vWorld.x * 0.003, 1.0));',
        '  col += uGlow * exp(-max(h, 0.0) * 9.0) * 0.42 * gx;',
        '  col += uGlow2 * exp(-max(h, 0.0) * 3.0) * 0.16;',
        '  if (uClouds > 0.5) {',
        '    float c = fbm(vec2(vWorld.x * 0.0016 + uTime * 0.006, vWorld.y * 0.0045));',
        '    c = smoothstep(0.42, 0.85, c);',
        '    col = mix(col, col * 1.7 + uGlow2 * 0.04, c * smoothstep(0.9, 0.12, h) * 0.65);',
        '  }',
        '  gl_FragColor = vec4(col * uDim, 1.0);',
        OUT_GLSL,
        '}',
      ].join('\n'),
      depthWrite: false,
      fog: false,
    });
    const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(5200, 2600), skyMat);
    skyMesh.position.set(0, 560, -1150);
    skyMesh.renderOrder = -10;
    scene.add(skyMesh);

    // 5.1 四層實心剪影繪景：逐層大氣染色（遠：偏霧色、低對比、去飽和；近：近黑剪影）
    function makeLayerMat(L, tex) {
      return new THREE.ShaderMaterial({
        uniforms: {
          map: { value: tex }, uSil: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
          uHazeAmt: { value: L.haze }, uBottom: { value: L.bottom }, uGroundV: { value: 1 - L.groundY / L.H },
          uGain: { value: L.gain }, uDesat: { value: L.desat }, uOpacity: { value: 1 }, uTime: { value: 0 }, uFlicker: { value: 1 }, uBaked: { value: 0 },
        },
        vertexShader: UV_VERT,
        fragmentShader: [
          'uniform sampler2D map; uniform vec3 uSil; uniform vec3 uHaze;',
          'uniform float uHazeAmt; uniform float uBottom; uniform float uGroundV; uniform float uGain; uniform float uDesat;',
          'uniform float uOpacity; uniform float uTime; uniform float uFlicker; uniform float uBaked;',
          'varying vec2 vUv; varying vec3 vWorld;',
          NOISE_GLSL,
          'void main() {',
          '  vec4 t = texture2D(map, vUv);',
          '  if (t.a < 0.004) discard;',
          // W25：霓虹主題的 Blender 分層圖已含剪影、窗光、招牌與霧，直接用圖片顏色（航空燈照樣閃）
          '  if (uBaked > 0.5) {',
          '    float bl = step(0.5, t.r) * step(t.g, 0.12) * step(t.b, 0.12);',
          '    float bc = hash12(floor(vUv * vec2(256.0, 96.0)));',
          '    float bb = mix(1.0, 0.2 + 0.8 * step(0.5, fract(uTime * (0.3 + bc * 0.3) + bc)), bl);',
          '    gl_FragColor = vec4(t.rgb * bb, t.a * uOpacity);',
          OUT_GLSL,
          '    return;',
          '  }',
          '  vec3 light = t.rgb;',
          '  float lum = dot(light, vec3(0.299, 0.587, 0.114));',
          '  light = mix(light, vec3(lum), uDesat);',
          // 航空警示燈：純紅像素緩慢閃爍
          '  float led = step(0.5, t.r) * step(t.g, 0.08) * step(t.b, 0.08);',
          '  float ch = hash12(floor(vUv * vec2(256.0, 96.0)));',
          '  float blink = mix(1.0, 0.15 + 0.85 * step(0.55, fract(uTime * (0.3 + ch * 0.3) + ch)), led);',
          // 少數窗格隨機閃爍
          '  float fl = 1.0;',
          '  if (uFlicker > 0.0 && lum > 0.02) {',
          '    float wh = hash12(floor(vUv * vec2(640.0, 200.0)));',
          '    if (wh > 0.988) fl = 1.0 - step(0.55, vnoise(vec2(uTime * 2.2, wh * 97.0)));',
          '  }',
          '  float bottom = smoothstep(uGroundV + 0.24, uGroundV - 0.02, vUv.y);',
          '  float haze = clamp(uHazeAmt + bottom * uBottom, 0.0, 0.96);',
          '  vec3 base = mix(uSil, uHaze, haze);',
          '  vec3 col = base + light * uGain * (1.0 - haze * 0.55) * fl * blink;',
          '  gl_FragColor = vec4(col, t.a * uOpacity);',
          OUT_GLSL,
          '}',
        ].join('\n'),
        transparent: true,
        depthWrite: false,
        fog: false,
      });
    }
    const layerTex = LAYER_DEFS.map((L, i) => mkTex(generateLayerCanvas(i, curTheme)));
    const layerMeshes = LAYER_DEFS.map((L, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L.pw, L.ph), makeLayerMat(L, layerTex[i]));
      m.position.set(0, L.y, L.z);
      m.renderOrder = -9 + i * 2;
      scene.add(m);
      return m;
    });
    // W25 霓虹 1982：Blender 預先算好的四層（assets/art/neon-city-layers.js，data URL；file:// 也能給 WebGL 用）。
    // 只在 neon 主題套用；載入前、躁動主題、網址 ?neon1982=0 時照舊用程式畫的天際線。
    const NEON_BAKED_OFF = /[?&]neon1982=0\b/.test(location.search);
    let neonBaked = null; // { street, L1…L4, facadeA-base… }：全部載入後才設
    // W25 街景模式：霓虹主選單改用一整張 Blender 預算街景（鏡頭同遊戲：高 15、水平、垂直視角 48°、21:9），
    // 關掉流動巨構、四層天際線、霧層、網格地板與天空；雨、無人機、全息人像、全息面板、飛車照舊即時畫。對局中照舊。
    const STREET_Z = -1500, STREET_H = 2 * Math.tan(THREE.MathUtils.degToRad(24)) * (120 - STREET_Z);
    const streetTex = new THREE.Texture(); streetTex.colorSpace = THREE.SRGBColorSpace;
    const streetMesh = new THREE.Mesh(new THREE.PlaneGeometry(STREET_H * 2560 / 1097, STREET_H),
      new THREE.MeshBasicMaterial({ map: streetTex, toneMapped: false, fog: false, depthWrite: false }));
    streetMesh.position.set(0, 15, STREET_Z); streetMesh.renderOrder = -30; streetMesh.visible = false;
    scene.add(streetMesh);
    const streetActive = () => curTheme === 'neon' && !!(neonBaked && neonBaked.street);
    let HOLO_AD_HOME = null; // 全息人像原本的位置（離開街景模式時還原）
    function applyNeonBaked() {
      const on = curTheme === 'neon' && !!neonBaked;
      layerMeshes.forEach((m, i) => {
        if (on) setTexCached(layerTex[i], neonBaked['L' + (i + 1)]);
        m.material.uniforms.uBaked.value = on ? 1 : 0;
      });
      if (on && neonBaked.street && streetTex.image !== neonBaked.street) { streetTex.image = neonBaked.street; streetTex.needsUpdate = true; }
      syncVisibility(!!(document.body && document.body.classList.contains('in-game')));
      // 兩側巨構外牆：牆面（混凝土、空調機、管線）＋窗光遮罩；非霓虹時由 setTheme 先畫回程式版
      if (on) winSets.forEach((s, i) => {
        const k = i === 0 ? 'facadeA' : 'facadeB';
        setTexCached(s.baseTex, neonBaked[k + '-base']); setTexCached(s.maskTex, neonBaked[k + '-mask']);
      });
    }
    function loadNeonBaked() {
      if (NEON_BAKED_OFF || neonBaked) return;
      const go = () => {
        const L = root.BA && root.BA.neonLayers; if (!L) return;
        const keys = Object.keys(L);
        const imgs = keys.map((k) => { const im = new Image(); im.src = L[k]; return im; });
        Promise.all(imgs.map((im) => (im.decode ? im.decode() : new Promise((r) => { im.onload = r; })))).then(() => {
          neonBaked = {}; keys.forEach((k, i) => { neonBaked[k] = imgs[i]; });
          if (curTheme === 'neon') applyNeonBaked();
        }).catch((e) => console.warn('[BG3D] neon layers', e));
      };
      if (root.BA && root.BA.neonLayers) { go(); return; }
      const s = document.createElement('script'); s.src = 'assets/art/neon-city-layers.js'; s.onload = go; document.head.appendChild(s);
    }
    loadNeonBaked();
    const layer1Mesh = layerMeshes[0];
    const layer2Mesh = layerMeshes[1];
    const layer3Mesh = layerMeshes[2];
    const layer4Mesh = layerMeshes[3];

    // 5.1b 地平線城市光暈（加法混合，緊貼最遠天際線底部）
    const glowMat = new THREE.ShaderMaterial({
      uniforms: { uGlow: { value: new THREE.Color() }, uStrength: { value: 0.32 } },
      vertexShader: UV_VERT,
      fragmentShader: [
        'uniform vec3 uGlow; uniform float uStrength;',
        'varying vec2 vUv; varying vec3 vWorld;',
        NOISE_GLSL,
        'void main() {',
        '  float g = exp(-pow((vWorld.y + 38.0) / 75.0, 2.0));',
        '  float n = 0.55 + 0.65 * vnoise(vec2(vWorld.x * 0.006, 3.0));',
        '  float e = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);',
        '  gl_FragColor = vec4(uGlow * g * n * e * uStrength, 1.0);',
        OUT_GLSL,
        '}',
      ].join('\n'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2600, 320), glowMat);
    glowMesh.position.set(0, -10, -860);
    glowMesh.renderOrder = -8;
    scene.add(glowMesh);

    // 5.1c 層間緩慢飄移的霧霾平面（噪聲 Shader，低畫質/行動裝置關閉）
    const HAZE_DEFS = [
      { z: -800, w: 2400, h: 420, y: 40, density: 0.6, speed: 0.006, sx: 5.0, sy: 1.6, seed: 3.1, order: -8 },
      { z: -690, w: 2108, h: 422, y: 31.6, density: 0.46, speed: -0.008, sx: 4.5, sy: 1.5, seed: 7.7, order: -6 },
      { z: -625, w: 1960, h: 418, y: 15, density: 0.34, speed: 0.011, sx: 4.0, sy: 1.4, seed: 12.4, order: -4 },
    ];
    const hazeMeshes = HAZE_DEFS.map((H) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uDensity: { value: H.density },
          uSpeed: { value: H.speed }, uScale: { value: new THREE.Vector2(H.sx, H.sy) }, uSeed: { value: H.seed }, uTime: { value: 0 },
        },
        vertexShader: UV_VERT,
        fragmentShader: [
          'uniform vec3 uColor; uniform vec3 uGlow; uniform float uDensity; uniform float uSpeed; uniform vec2 uScale;',
          'uniform float uSeed; uniform float uTime;',
          'varying vec2 vUv; varying vec3 vWorld;',
          NOISE_GLSL,
          'void main() {',
          '  vec2 p = vUv * uScale + vec2(uTime * uSpeed * 10.0, uSeed);',
          '  float w = fbm(p * 0.6 + vec2(uSeed, uTime * 0.02));',
          '  float n = fbm(p + vec2(w * 0.9, 0.0));',
          '  n = smoothstep(0.28, 0.8, n);',
          '  float vm = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.42, vUv.y);',
          '  float hm = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);',
          '  float a = uDensity * (0.22 + 0.78 * n) * vm * hm;',
          '  vec3 col = uColor * (0.85 + 0.35 * n) + uGlow * 0.1 * (1.0 - vUv.y);',
          '  gl_FragColor = vec4(col, a);',
          OUT_GLSL,
          '}',
        ].join('\n'),
        transparent: true,
        depthWrite: false,
        fog: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(H.w, H.h), mat);
      m.position.set(0, H.y, H.z);
      m.renderOrder = H.order;
      scene.add(m);
      return m;
    });

    // 5.1c-2 街面發光薄霧（還原 gavin 版的霧感）：貼地、偏青色、緩慢流動，
    // 由近到遠逐片變濃 → 保留「遠亮近暗」的層次；對局時隱藏。
    const MIST_DEFS = [
      { z: -140, w: 900, h: 110, y: -7, density: 0.26, speed: 0.012, sx: 3.5, sy: 1.2, seed: 2.2, order: 2 },
      { z: -300, w: 1150, h: 125, y: 0, density: 0.28, speed: -0.009, sx: 4.0, sy: 1.3, seed: 5.5, order: 1 },
      { z: -480, w: 1450, h: 145, y: 10, density: 0.3, speed: 0.007, sx: 4.5, sy: 1.4, seed: 9.1, order: -3 },
    ];
    const mistMeshes = MIST_DEFS.map((M) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color() }, uDensity: { value: M.density }, uSpeed: { value: M.speed },
          uScale: { value: new THREE.Vector2(M.sx, M.sy) }, uSeed: { value: M.seed }, uTime: { value: 0 },
        },
        vertexShader: UV_VERT,
        fragmentShader: [
          'uniform vec3 uColor; uniform float uDensity; uniform float uSpeed; uniform vec2 uScale; uniform float uSeed; uniform float uTime;',
          'varying vec2 vUv; varying vec3 vWorld;',
          NOISE_GLSL,
          'void main() {',
          '  vec2 p = vUv * uScale + vec2(uTime * uSpeed * 10.0, uSeed);',
          '  float n = fbm(p + vec2(fbm(p * 0.5 + uSeed) * 0.8, uTime * 0.03));',
          '  n = smoothstep(0.25, 0.8, n);',
          '  float vm = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.3, vUv.y);',
          '  float hm = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);',
          '  float a = uDensity * (0.3 + 0.7 * n) * vm * hm;',
          '  gl_FragColor = vec4(uColor * (0.8 + 0.5 * n), a);',
          OUT_GLSL,
          '}',
        ].join('\n'),
        transparent: true,
        depthWrite: false,
        fog: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(M.w, M.h), mat);
      m.position.set(0, M.y, M.z);
      m.renderOrder = M.order;
      scene.add(m);
      return m;
    });

    // 5.1d 主視覺巨幅看板（消失點附近唯一高亮焦點）
    const heroGroup = new THREE.Group();
    scene.add(heroGroup);
    let heroTex = mkTex(generateHeroCanvas(curTheme));
    const heroMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: heroTex }, uTime: { value: 0 }, uGlitch: { value: 1 }, uIntensity: { value: 1.8 }, uPulse: { value: 0 }, uFade: { value: 1 }, uCrt: { value: 1 }, uOrd: { value: [0, 1, 2, 3, 4, 5, 6, 7, 8] }, uGrain: { value: 0 } },
      vertexShader: UV_VERT,
      fragmentShader: [
        'uniform sampler2D map; uniform float uTime; uniform float uGlitch; uniform float uIntensity; uniform float uPulse; uniform float uFade; uniform float uCrt; uniform float uOrd[9]; uniform float uGrain;',
        'varying vec2 vUv; varying vec3 vWorld;',
        NOISE_GLSL,
        'void main() {',
        '  vec2 uv = vUv;',
        '  float gt = floor(uTime * 12.0);',
        '  float gOn = step(0.955, hash12(vec2(gt, 1.7))) * uGlitch;',
        '  float row = floor(uv.y * 22.0);',
        '  float band = step(0.55, hash12(vec2(row, gt)));',
        '  uv.x += gOn * band * (hash12(vec2(gt, row + 3.0)) - 0.5) * 0.09;',
        '  float split = 0.0022 + gOn * 0.014;',
        '  vec3 c;',
        '  c.r = texture2D(map, uv + vec2(split, 0.0)).r;',
        '  c.g = texture2D(map, uv).g;',
        '  c.b = texture2D(map, uv - vec2(split, 0.0)).b;',
        '  float scan = 0.8 + 0.2 * sin(vUv.y * 704.0 * 3.14159);',
        '  float roll = 1.0 + 0.14 * exp(-pow((fract(vUv.y - uTime * 0.12) - 0.5) * 12.0, 2.0));',
        '  float edge = smoothstep(0.0, 0.02, vUv.x) * smoothstep(1.0, 0.98, vUv.x) * smoothstep(0.0, 0.015, vUv.y) * smoothstep(1.0, 0.985, vUv.y);',
        '  float dim = 1.0 - gOn * 0.35 * hash12(vec2(gt, 9.0));',
        '  vec3 col = c * scan * roll * edge * dim * uIntensity * (1.0 + uPulse * 0.3);',
        // W25 九宮格開關機（uCrt 0→1）：3×3 每格照 uOrd 的順序快速錯落亮起（亮起瞬間閃白、閃爍），格與格之間有暗縫；全亮後縫消失。舊模式 uCrt 固定 1
        '  if (uCrt < 0.999) {',
        '    vec2 cg = min(floor(vUv * 3.0), vec2(2.0));',
        '    vec2 cf = fract(vUv * 3.0);',
        '    float lit = (uCrt - uOrd[int(cg.x + cg.y * 3.0)] / 9.0 * 0.72) / 0.28;',
        '    if (lit <= 0.0 || min(min(cf.x, 1.0 - cf.x), min(cf.y, 1.0 - cf.y)) < 0.012) discard;',
        '    float tf = lit < 0.5 ? step(0.35, hash12(vec2(floor(uTime * 40.0), cg.x + cg.y * 3.0))) : 1.0;',
        '    col = (col * min(1.0, lit * 1.6) + vec3(0.8, 0.95, 1.0) * pow(max(0.0, 1.0 - lit), 3.0) * 0.8) * tf;',
        '  }',
        '  if (uGrain > 0.0) { float gr = hash12(floor(gl_FragCoord.xy / 2.0) + floor(uTime * 16.0) * vec2(7.0, 13.0)); col *= 1.0 + (gr - 0.5) * uGrain; col += vec3(0.03, 0.025, 0.04) * uGrain * step(0.86, gr); }',
        '  gl_FragColor = vec4(col, uFade);',
        OUT_GLSL,
        '}',
      ].join('\n'),
      fog: false,
    });
    const heroMesh = new THREE.Mesh(new THREE.PlaneGeometry(HERO.w, HERO.h), heroMat);
    heroMesh.position.set(HERO.x, HERO.y, HERO.z);
    heroGroup.add(heroMesh);
    const heroBezel = new THREE.Mesh(new THREE.BoxGeometry(HERO.w + 8, HERO.h + 8, 3), new THREE.MeshBasicMaterial({ color: 0x050506, fog: false }));
    heroBezel.position.set(HERO.x, HERO.y, HERO.z - 2);
    heroGroup.add(heroBezel);
    // W25 街景模式的底板：取代工整黑框。邊緣是數位破損（方塊、掃描線錯位），表面有粗顆粒
    const boardBackMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uAspect: { value: 1 } },
      vertexShader: UV_VERT,
      fragmentShader: [
        'uniform float uTime; uniform float uFade; uniform float uAspect;',
        'varying vec2 vUv; varying vec3 vWorld;',
        NOISE_GLSL,
        'void main() {',
        // 數位破損：幾條橫列整條錯位（掃描線撕裂），邊緣由硬邊方塊組成、越外越稀疏，少數方塊會跳動
        '  float row = floor(vUv.y * 44.0);',
        '  float rowOn = step(0.74, hash12(vec2(row, 3.1)));',
        '  float shift = rowOn * (hash12(vec2(row, 8.7 + floor(uTime * 1.5) * step(0.8, hash12(vec2(row, 5.0))))) - 0.5) * 0.09;',
        '  vec2 uv2 = vec2(vUv.x + shift, vUv.y);',
        '  vec2 q = vec2(uv2.x * uAspect, uv2.y);',
        '  vec2 fine = floor(q * 64.0), coarse = floor(q * 22.0);',
        '  vec2 cq = (fine + 0.5) / 64.0;',
        '  float d = min(min(cq.x, uAspect - cq.x), min(cq.y, 1.0 - cq.y));',
        '  if (d <= 0.0) discard;',
        '  float tick = floor(uTime * 5.0);',
        '  float jf = hash12(fine + 0.5 + tick * step(0.93, hash12(fine + 2.0)));',
        '  float jc = hash12(coarse + 7.5 + floor(uTime * 2.0) * step(0.9, hash12(coarse + 4.0)));',
        '  float keep = smoothstep(0.0, 0.07, d);',
        '  if (jf > keep + 0.05 || jc > smoothstep(-0.01, 0.045, d) + 0.12) discard;',
        '  float a = 1.0;',
        '  float gr = hash12(floor(gl_FragCoord.xy / 2.0) + floor(uTime * 16.0) * vec2(7.0, 13.0));',
        '  vec3 col = vec3(0.002, 0.0017, 0.003) + vec3(0.016, 0.014, 0.02) * pow(gr, 3.0);',
        '  col += vec3(0.012, 0.05, 0.06) * step(0.985, hash12(fine + 11.0)) * (1.0 - smoothstep(0.0, 0.06, d));', // 邊上偶有帶色的壞點
        '  gl_FragColor = vec4(col, a * uFade);',
        OUT_GLSL,
        '}',
      ].join('\n'),
      transparent: true, depthWrite: false, fog: false,
    });
    const boardBack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), boardBackMat);
    boardBack.visible = false; boardBack.renderOrder = -1;
    heroGroup.add(boardBack);
    // 光暈溢散到霧中（暗主題沒有 Bloom 時也能感覺到發光）
    const heroSpillMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uStrength: { value: 0.5 } },
      vertexShader: UV_VERT,
      fragmentShader: [
        'uniform vec3 uColor; uniform float uStrength;',
        'varying vec2 vUv; varying vec3 vWorld;',
        'void main() {',
        '  vec2 q = (vUv - 0.5) * vec2(1.0, 1.25);',
        '  float g = exp(-dot(q, q) * 9.0);',
        '  gl_FragColor = vec4(uColor * g * uStrength, 1.0);',
        OUT_GLSL,
        '}',
      ].join('\n'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const heroSpill = new THREE.Mesh(new THREE.PlaneGeometry(HERO.w * 2.8, HERO.h * 2.4), heroSpillMat);
    heroSpill.position.set(HERO.x, HERO.y - 8, HERO.z - 4);
    heroGroup.add(heroSpill);

    // 5.15 遠景層間車流光點
    const trafficGroup = new THREE.Group();
    scene.add(trafficGroup);
    const trafficCount = 28;
    const trafficGeo = new THREE.BufferGeometry();
    const trafficPositions = new Float32Array(trafficCount * 6);
    const trafficSpeeds = new Float32Array(trafficCount);
    for (let i = 0; i < trafficCount; i++) {
      const isUpper = i % 2 === 0;
      const tx = (Math.random() - 0.5) * 1200;
      const ty = isUpper ? 78 : 68;
      const tz = -620 + (Math.random() - 0.5) * 40;
      const len = 14 + Math.random() * 12;
      const dir = isUpper ? -1 : 1;
      trafficPositions.set([tx, ty, tz, tx + len * dir, ty, tz], i * 6);
      trafficSpeeds[i] = (isUpper ? -95 : 105) * (0.8 + Math.random() * 0.4);
    }
    trafficGeo.setAttribute('position', new THREE.BufferAttribute(trafficPositions, 3));
    const trafficMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending });
    trafficGroup.add(new THREE.LineSegments(trafficGeo, trafficMat));

    // 5.2 3D 透視地表方格網（主選單用；對局中隱藏，交給 CSS #floor）
    let gridTex = mkTex(generateGridCanvas(curTheme));
    gridTex.wrapS = THREE.RepeatWrapping;
    gridTex.wrapT = THREE.RepeatWrapping;
    gridTex.repeat.set(28, 28);
    const floorMat = new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
    const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -60, -350);
    scene.add(floorMesh);

    // 不透明濕柏油地面：遮住繪景層地平線以下的部分，並隨霧氣在遠處融入霧霾色
    const groundMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(4000, 1800), groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(0, -60.6, -250);
    groundMesh.renderOrder = -7;
    scene.add(groundMesh);

    let groundStreakTex = mkTex(generateGroundReflectionCanvas(curTheme));
    groundStreakTex.wrapS = THREE.RepeatWrapping;
    groundStreakTex.wrapT = THREE.RepeatWrapping;
    const groundSheenMat = new THREE.ShaderMaterial({
      uniforms: {
        tStreak: { value: groundStreakTex },
        uTime: { value: 0 },
        uOpacity: { value: 0.45 },
      },
      vertexShader: [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D tStreak;',
        'uniform float uTime;',
        'uniform float uOpacity;',
        'varying vec2 vUv;',
        'float h21(vec2 p) {',
        '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
        '  p3 += dot(p3, p3.yzx + 33.33);',
        '  return fract((p3.x + p3.y) * p3.z);',
        '}',
        'float vn(vec2 p) {',
        '  vec2 i = floor(p), f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'void main() {',
        '  vec2 uv = vUv;',
        // 1. 柏油路面高頻顆粒碎石紋理 (Asphalt micro-grain texture)
        '  float grain = vn(uv * vec2(140.0, 280.0));',
        // 2. 靜態路面水窪積水遮罩 (Puddle distribution in pavement depressions)
        '  float pNoise = vn(uv * vec2(7.0, 15.0)) * 0.7 + vn(uv * vec2(16.0, 32.0)) * 0.3;',
        '  float puddle = smoothstep(0.40, 0.62, pNoise);',
        // 3. 雨水打在水面上的細微毛細擾動 (Fine capillary micro-ripples inside puddles, no large lake swells)
        '  vec2 microRipple = vec2(',
        '    sin(uv.y * 320.0 + uTime * 5.5 + grain * 6.28),',
        '    cos(uv.x * 280.0 + uTime * 4.8 + grain * 6.28)',
        '  ) * 0.0012 * puddle;',
        '  vec4 streak = texture2D(tStreak, uv + microRipple);',
        // 4. 水窪與濕柏油表面反射率（水窪鏡面亮清，非水窪柏油顆粒漫射）
        '  float surfaceSheen = mix(0.35 + grain * 0.20, 1.0, puddle);',
        // 5. 雨滴撞擊微閃爍
        '  float shimmer = vn(uv * vec2(60.0, 120.0) + vec2(uTime * 1.5, -uTime * 2.2));',
        '  float glint = smoothstep(0.80, 0.96, shimmer) * puddle * 0.35;',
        // 6. 地平線景深平滑衰減
        '  float depthFade = smoothstep(1.0, 0.70, uv.y) * smoothstep(0.0, 0.08, uv.y);',
        '  vec3 col = streak.rgb * surfaceSheen * (1.0 + glint * 1.3);',
        '  float alpha = streak.a * uOpacity * depthFade;',
        '  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));',
        '}',
      ].join('\n'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const groundSheen = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1200), groundSheenMat);
    groundSheen.rotation.x = -Math.PI / 2;
    groundSheen.position.set(0, -59.5, -300);
    scene.add(groundSheen);

    const horizonMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const horizonLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1000, -59, -500), new THREE.Vector3(1000, -59, -500),
    ]), horizonMat);
    scene.add(horizonLine);

    // 5.3 看板 / 跑馬燈 / 店招 / 立面貼圖池
    const billboardTexPool = [];
    for (let i = 0; i < 8; i++) billboardTexPool.push(mkTex(generateBillboardCanvas(curTheme, i)));
    const LEFT_SET = [0, 1, 2, 3];
    const RIGHT_SET = [4, 5, 6, 7];

    let marqueeTex = mkTex(generateMarqueeCanvas(curTheme));
    marqueeTex.wrapS = THREE.RepeatWrapping;
    marqueeTex.wrapT = THREE.ClampToEdgeWrapping;

    const signTexV = SIGN_SPECS_V.map((sp) => mkTex(generateSignCanvas(sp.word, true, pal(curTheme).signs[sp.col], sp.dead)));
    const signTexH = SIGN_SPECS_H.map((sp) => mkTex(generateSignCanvas(sp.word, false, pal(curTheme).signs[sp.col], sp.dead)));
    const signSideMat = new THREE.MeshStandardMaterial({ color: 0x1a1a20, roughness: 0.7, metalness: 0.4 });

    const winUniforms = { uWinTime: { value: 0 }, uWinFlicker: { value: 1 } };
    const FACADE_SEEDS = [101, 202];
    const winSets = FACADE_SEEDS.map((seed) => {
      const f = generateFacade(curTheme, seed);
      const baseTex = mkTex(f.base);
      const maskTex = mkTex(f.mask);
      [baseTex, maskTex].forEach((t) => { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; });
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.8, metalness: 0.2, map: baseTex,
        emissive: 0xffffff, emissiveMap: maskTex, emissiveIntensity: 1.9,
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWinTime = winUniforms.uWinTime;
        shader.uniforms.uWinFlicker = winUniforms.uWinFlicker;
        shader.fragmentShader = 'uniform float uWinTime;\nuniform float uWinFlicker;\n' + shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          [
            '#ifdef USE_EMISSIVEMAP',
            '  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );',
            '  vec2 wcell = floor(vEmissiveMapUv * vec2(' + WIN_COLS + '.0, ' + WIN_ROWS + '.0));',
            '  float wh = fract(sin(dot(wcell, vec2(12.9898, 78.233))) * 43758.5453);',
            '  float wf = 1.0;',
            '  if (wh > 0.965) {',
            '    float ph = floor(uWinTime * (0.8 + wh * 4.0) + wh * 91.0);',
            '    wf = mix(1.0, 0.2 + 0.8 * step(0.4, fract(sin(ph * 1.37 + wh) * 4375.85)), uWinFlicker);',
            '  }',
            '  totalEmissiveRadiance *= emissiveColor.rgb * wf;',
            '#endif',
          ].join('\n')
        );
      };
      mat.customProgramCacheKey = () => 'ba-window-flicker';
      return { mat, baseTex, maskTex, seed, litRatio: f.litRatio };
    });

    const darkMat = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.85, metalness: 0.3 });
    const buildings = [];
    const signs = [];
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);
    const bRng = mkRng(777);

    function addSigns(root, isLeft, w, h, d) {
      const inner = isLeft ? 1 : -1;
      const nV = 1 + (bRng() < 0.55 ? 1 : 0);
      const used = {};
      for (let k = 0; k < nV; k++) {
        let idx = Math.floor(bRng() * signTexV.length);
        if (used[idx]) idx = (idx + 3) % signTexV.length;
        used[idx] = true;
        const tex = signTexV[idx];
        const sw = 6.5;
        const sh = sw * (tex.image.height / tex.image.width);
        const front = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff });
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 1.2), [signSideMat, signSideMat, signSideMat, signSideMat, front, front]);
        const y = -60 + 14 + bRng() * Math.max(4, h * 0.7 - sh) + sh / 2;
        mesh.position.set(inner * (w / 2 + sw / 2 + 0.6), y, d / 2 - 5 - k * (d * 0.35) - bRng() * 8);
        root.add(mesh);
        const r = bRng();
        const sg = { mat: front, mode: r < 0.12 ? 'dead' : (r < 0.34 ? 'flicker' : (r < 0.44 ? 'buzz' : 'ok')), base: 0.7 + bRng() * 0.35, seed: bRng() * 100 };
        front.color.setScalar(sg.mode === 'dead' ? 0.09 : sg.base);
        signs.push(sg);
      }
      if (bRng() < 0.75) {
        const idx = Math.floor(bRng() * signTexH.length);
        const tex = signTexH[idx];
        const hw = Math.min(w * 0.6, 26);
        const hh = hw * (tex.image.height / tex.image.width);
        const front = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(hw, hh), front);
        mesh.position.set(inner * (w / 2 - hw / 2 - 3), -60 + 9 + bRng() * 16 + hh / 2, d / 2 + 0.6);
        root.add(mesh);
        const r = bRng();
        const sg = { mat: front, mode: r < 0.1 ? 'dead' : (r < 0.3 ? 'flicker' : 'ok'), base: 0.75 + bRng() * 0.3, seed: bRng() * 100 };
        front.color.setScalar(sg.mode === 'dead' ? 0.09 : sg.base);
        signs.push(sg);
      }
    }

    function createMegastructure(side, initialZ, typeIdx, billboardIdx, k) {
      const root = new THREE.Group();
      const isLeft = side === 'left';
      const winMat = winSets[(k + (isLeft ? 0 : 1)) % 2].mat;
      let bMesh = null;
      let screenMesh = null;
      let w = 80, h = 170, d = 80;

      if (typeIdx === 0) {
        w = 95; h = 190; d = 85;
        const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), winMat);
        bodyMesh.position.y = -60 + h / 2;
        root.add(bodyMesh);
        // 側面廣告屏：縮小、調暗，主視覺留給中央巨幅看板
        const screenMat = new THREE.MeshBasicMaterial({ map: billboardTexPool[billboardIdx], side: THREE.DoubleSide });
        screenMat.color.setScalar(0.55);
        screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, h * 0.34), screenMat);
        screenMesh.position.set(isLeft ? (w / 2 + 1) : -(w / 2 + 1), -60 + h * 0.62, d * 0.12);
        screenMesh.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
        root.add(screenMesh);
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.8, 45, 6), darkMat);
        ant.position.set(w * 0.2, -60 + h + 22.5, 0);
        root.add(ant);
        const bMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
        bMesh = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 8), bMat);
        bMesh.position.set(w * 0.2, -60 + h + 45, 0);
        bMesh.userData.isBeacon = true;
        root.add(bMesh);
      } else if (typeIdx === 1) {
        w = 70; h = 210; d = 70;
        const cylMesh = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 28), winMat);
        cylMesh.position.y = -60 + h / 2;
        root.add(cylMesh);
        const ringMat = new THREE.MeshBasicMaterial({ map: marqueeTex, side: THREE.DoubleSide });
        ringMat.color.setScalar(0.4);
        const ringMesh = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 + 1.2, w / 2 + 1.2, h * 0.2, 28, 1, true), ringMat);
        ringMesh.position.y = -60 + h * 0.36;
        root.add(ringMesh);
        // 實心暗色圓頂（取代線框）
        const dome = new THREE.Mesh(new THREE.ConeGeometry(w / 2, 35, 24), darkMat);
        dome.position.set(0, -60 + h + 17.5, 0);
        root.add(dome);
      } else if (typeIdx === 2) {
        w = 80; h = 160; d = 75;
        const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), winMat);
        boxMesh.position.y = -60 + h / 2;
        root.add(boxMesh);
        // 退縮樓頂
        const set1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 26, d * 0.7), winMat);
        set1.position.set(isLeft ? -w * 0.12 : w * 0.12, -60 + h + 13, -d * 0.1);
        root.add(set1);
      } else if (typeIdx === 3) {
        w = 90; h = 180; d = 60;
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(38, h, d), winMat);
        t1.position.set(-25, -60 + h / 2, 0);
        root.add(t1);
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(38, h * 0.85, d), winMat);
        t2.position.set(25, -60 + (h * 0.85) / 2, 0);
        root.add(t2);
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(32, 12, 28), darkMat);
        bridge.position.set(0, -60 + h * 0.62, 0);
        root.add(bridge);
      } else {
        w = 85; h = 145; d = 85;
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), winMat);
        base.position.y = -60 + h / 2;
        root.add(base);
        const topTower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.45, 60, d * 0.45), winMat);
        topTower.position.set(isLeft ? -w * 0.15 : w * 0.15, -60 + h + 30, 0);
        root.add(topTower);
      }

      // 共通頂樓機組：冷氣箱、水塔、天線、警示燈（位置不對稱）
      if (typeIdx !== 1) {
        const hvac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.35, 12, d * 0.35), darkMat);
        hvac.position.set(w * (bRng() * 0.4 - 0.2), -60 + h + 6, d * 0.18);
        root.add(hvac);
        if (bRng() < 0.7) {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 12, 12), darkMat);
          tank.position.set(-w * 0.22, -60 + h + 10, -d * 0.2);
          root.add(tank);
          const roofCone = new THREE.Mesh(new THREE.ConeGeometry(5.6, 5, 12), darkMat);
          roofCone.position.set(-w * 0.22, -60 + h + 18.5, -d * 0.2);
          root.add(roofCone);
        }
        const mastH = 18 + bRng() * 26;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.2, mastH, 6), darkMat);
        mast.position.set(w * 0.1, -60 + h + mastH / 2, 0);
        root.add(mast);
        const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 8), beaconMat);
        beacon.position.set(w * 0.1, -60 + h + mastH, 0);
        beacon.userData.isBeacon = true;
        root.add(beacon);
      }

      addSigns(root, isLeft, w, h, d);

      // 橫向位置限制：絕不進入中央打牌通道 (|x| >= 175)；左側較密較近（不對稱）
      const x = isLeft ? -175 - Math.random() * 95 : 185 + Math.random() * 130;
      root.position.set(x, 0, initialZ);
      buildingGroup.add(root);
      buildings.push({ root, side, w, h, d, bMesh, screenMesh, typeIdx, billboardIdx });
    }

    const leftZ = [-560, -460, -360, -260, -160, -60, +40];
    const rightZ = [-510, -410, -310, -210, -110, -10, +90];
    leftZ.forEach((z, i) => createMegastructure('left', z, i % 5, LEFT_SET[i % 4], i));
    rightZ.forEach((z, i) => createMegastructure('right', z, (i + 2) % 5, RIGHT_SET[i % 4], i));

    // 5.4 懸浮全息投影：弧面 + 菲涅耳邊光 + 掃描線 + 閃爍，使用獨立圖樣
    const holograms = [];
    const hologramGroup = new THREE.Group();
    scene.add(hologramGroup);
    const holoTexPool = [0, 1, 2].map((i) => mkTex(generateHoloCanvas(i)));
    const holoVert = [
      'varying vec2 vUv; varying vec3 vN; varying vec3 vV;',
      'void main() {',
      '  vUv = uv;',
      '  vN = normalize(normalMatrix * normal);',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  vV = -mv.xyz;',
      '  gl_Position = projectionMatrix * mv;',
      '}',
    ].join('\n');
    const holoFrag = [
      'uniform sampler2D map; uniform vec3 uColor; uniform float uTime; uniform float uSeed; uniform float uOpacity;',
      'varying vec2 vUv; varying vec3 vN; varying vec3 vV;',
      NOISE_GLSL,
      'void main() {',
      '  vec4 tex = texture2D(map, vUv);',
      '  float lum = max(tex.r, max(tex.g, tex.b));',
      '  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);',
      '  float scan = 0.55 + 0.45 * sin(vUv.y * 240.0 - uTime * 7.0);',
      '  float sweep = exp(-pow((vUv.y - fract(uTime * 0.33 + uSeed)) * 30.0, 2.0));',
      '  float fl = 0.8 + 0.2 * vnoise(vec2(uTime * 9.0, uSeed * 13.0));',
      '  fl *= 1.0 - 0.65 * step(0.95, hash12(vec2(floor(uTime * 7.0), uSeed)));',
      '  float edge = smoothstep(0.05, 0.0, vUv.x) + smoothstep(0.95, 1.0, vUv.x) + (smoothstep(0.03, 0.0, vUv.y) + smoothstep(0.97, 1.0, vUv.y)) * 0.6;',
      '  float body = 0.05 + lum * scan * 1.15;',
      '  vec3 col = uColor * (body + fres * 0.8 + edge * 0.45 + sweep * 0.35);',
      '  gl_FragColor = vec4(col * fl * uOpacity, 1.0);',
      OUT_GLSL,
      '}',
    ].join('\n');

    function createHologram(x, y, z, w, h, designIdx, colorKey) {
      const R = w * 0.9;
      const theta = w / R;
      const geo = new THREE.CylinderGeometry(R, R, h, 20, 1, true, -theta / 2, theta);
      geo.translate(0, 0, -R);
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: holoTexPool[designIdx % 3] }, uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uOpacity: { value: 0.8 } },
        vertexShader: holoVert,
        fragmentShader: holoFrag,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      hologramGroup.add(mesh);
      holograms.push({ mesh, mat, colorKey, designIdx, baseY: y, baseRotY: (x < 0 ? 0.35 : -0.35), seed: Math.random() * 10 });
    }
    createHologram(-96, 90, -150, 40, 34, 0, 'accent2');
    createHologram(100, 66, -270, 28, 28, 1, 'accent');
    createHologram(-114, 130, -390, 34, 30, 2, 'accent2');

    // 5.4a W25 全息面板的 3D 小物：錦鯉（8 字游動、擺尾）、安眠膠囊（自轉、偶爾打開）。
    // 模型 assets/models/holo-props.js（Blender 程序建模，data 內嵌；file:// 可用）；掛在面板底下跟著浮動；面板改畫只有文字的版本（字永遠平面、面向鏡頭）。
    const holoProps = []; // { kind, group, mats[], parts }
    const holoPropVert = [
      'attribute float aU; attribute float aFin;',
      'uniform float uTime; uniform float uSwim;',
      'varying vec3 vN; varying vec3 vV; varying float vFin; varying float vY;',
      'void main() {',
      '  vec3 p = position;',
      // 擺尾：越靠尾巴擺幅越大（錦鯉身體沿 +X，側向是 Z）
      '  p.z += uSwim * sin(aU * 6.0 - uTime * 5.0) * 0.09 * (0.15 + aU * aU);',
      '  vFin = aFin;',
      '  vN = normalize(normalMatrix * normal);',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
      '  vV = -mv.xyz; vY = (modelMatrix * vec4(p, 1.0)).y;',
      '  gl_Position = projectionMatrix * mv;',
      '}',
    ].join('\n');
    const holoPropFrag = [
      'uniform vec3 uColor; uniform float uTime; uniform float uSeed; uniform float uOpacity;',
      'varying vec3 vN; varying vec3 vV; varying float vFin; varying float vY;',
      NOISE_GLSL,
      'void main() {',
      '  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);',
      '  float scan = 0.6 + 0.4 * sin(vY * 2.2 - uTime * 6.0);',
      '  float fl = 0.85 + 0.15 * vnoise(vec2(uTime * 8.0, uSeed * 11.0));',
      '  fl *= 1.0 - 0.6 * step(0.96, hash12(vec2(floor(uTime * 6.0), uSeed)));',
      '  float body = 0.16 + fres * 1.7 + vFin * 0.55;',
      '  gl_FragColor = vec4(uColor * body * scan * fl * uOpacity, 1.0);',
      OUT_GLSL,
      '}',
    ].join('\n');
    function holoPropGeo(m) {
      const b64 = (s, T) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b64(m.pos, Float32Array), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(b64(m.nor, Float32Array), 3));
      g.setAttribute('aU', new THREE.BufferAttribute(b64(m.u, Float32Array), 1));
      g.setAttribute('aFin', new THREE.BufferAttribute(b64(m.fin, Float32Array), 1));
      g.setIndex(new THREE.BufferAttribute(b64(m.idx, Uint16Array), 1));
      return g;
    }
    function holoPropMat(swim) {
      return new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uOpacity: { value: 0.9 }, uSwim: { value: swim } },
        vertexShader: holoPropVert, fragmentShader: holoPropFrag,
        transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
      });
    }
    function buildHoloProps() {
      const M = root.BA && root.BA.holoProps; if (!M || holoProps.length) return;
      holograms.forEach((h) => {
        const k = h.designIdx % 3;
        if (k === 1) return; // 「夢」字環維持平面
        const group = new THREE.Group(); const mats = [];
        if (k === 0) {
          const mat = holoPropMat(1); mats.push(mat);
          const fish = new THREE.Mesh(holoPropGeo(M.koi), mat); fish.scale.setScalar(19);
          group.add(fish);
          holoProps.push({ kind: 'koi', h, group, mats, fish });
        } else {
          const ma = holoPropMat(0), mb = holoPropMat(0); mats.push(ma, mb);
          const pill = new THREE.Group(); pill.scale.setScalar(16);
          const a = new THREE.Mesh(holoPropGeo(M.capA), ma), b = new THREE.Mesh(holoPropGeo(M.capB), mb);
          pill.add(a, b); group.add(pill);
          holoProps.push({ kind: 'pill', h, group, mats, pill, a, b });
        }
        group.position.set(0, 2, 7); // 面板前方
        h.mesh.add(group);
        mats.forEach((m) => m.uniforms.uColor.value.set(pal(curTheme)[h.colorKey]));
        h.mat.uniforms.map.value = holoTexText[k];
      });
    }
    const holoTexText = [mkTex(generateHoloCanvas(0, true)), null, mkTex(generateHoloCanvas(2, true))];
    // W25 中央全息半身像（取代街景模式的巨幅看板）：半人半機械，約 40 秒轉一圈。
    // 人的那半邊洋紅＋邊光；機械那半邊（aU＝1）青色＋電路格線；機械零件（aFin＝1）亮青白。
    const BOARD = { x: -2, y: 84, z: -430, w: 109, h: 150 }; // 街景模式的中央看板（與女體全息同一個位置輪流出現）
    const BUST = { x: BOARD.x - 4, y: 38, z: BOARD.z + 40, h: 92, period: 30 }; // 站在看板前、下緣留給看板文字；旋轉時不穿進看板 // 街道右上方（全息人像在中央，不重疊）
    let bust = null;
    function buildBust() {
      const M = root.BA && root.BA.holoProps; if (!M || !M.bust || bust) return;
      const eye = M.bust.eye || [0, 0.67, 0.3];
      // uScan：顯示到多高（局部 y，模型高 1）；掃描線下方一小段先只有線框，再填滿。uTear：離場的訊號撕裂；uGlitch：顯示中偶發錯位的強度
      const shared = { uTime: { value: 0 }, uScan: { value: 0 }, uTear: { value: 0 }, uGlitch: { value: 1 } };
      const bustVert = [
        'attribute float aU; attribute float aFin;',
        'uniform float uTime; uniform float uTear; uniform float uGlitch;',
        'varying vec3 vN; varying vec3 vV; varying float vU; varying float vFin; varying vec3 vL;',
        NOISE_GLSL,
        'void main() {',
        '  vU = aU; vFin = aFin; vL = position;',
        '  vec3 p = position;',
        '  float gt = floor(uTime * 11.0);',
        '  float gOn = max(step(0.978, hash12(vec2(gt, 4.3))) * uGlitch, uTear);',
        '  float row = floor(p.y * 26.0);',
        '  p.x += gOn * step(0.5, hash12(vec2(row, gt))) * (hash12(vec2(gt, row + 2.0)) - 0.5) * (0.05 + uTear * 0.14);',
        '  vN = normalize(normalMatrix * normal);',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz;',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n');
      const mat = new THREE.ShaderMaterial({
        uniforms: Object.assign({ uHuman: { value: new THREE.Color() }, uMech: { value: new THREE.Color() }, uSeed: { value: Math.random() * 10 }, uOpacity: { value: 0.95 }, uEye: { value: new THREE.Vector3(eye[0], eye[1], eye[2]) }, uEyeGlow: { value: 0 } }, shared),
        vertexShader: bustVert,
        fragmentShader: [
          'uniform vec3 uHuman; uniform vec3 uMech; uniform float uTime; uniform float uSeed; uniform float uOpacity; uniform float uScan; uniform vec3 uEye; uniform float uEyeGlow;',
          'varying vec3 vN; varying vec3 vV; varying float vU; varying float vFin; varying vec3 vL;',
          NOISE_GLSL,
          'void main() {',
          '  if (vL.y > uScan) discard;',
          '  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);',
          '  float scan = 0.78 + 0.22 * sin(vL.y * 260.0 - uTime * 5.0);',
          '  float sweep = exp(-pow((vL.y - fract(uTime * 0.12 + uSeed)) * 18.0, 2.0));',
          // 機械半邊：電路格線（局部座標的細網格），偶爾有光點沿著流過
          '  vec3 g = abs(fract(vL * 20.0) - 0.5);',
          '  float grid = 1.0 - smoothstep(0.0, 0.05, min(min(g.x, g.y), g.z));',
          '  float pulse = pow(max(0.0, sin(vL.y * 26.0 + vL.z * 15.0 - uTime * 2.6)), 28.0) * grid;',
          '  float fl = 0.86 + 0.14 * vnoise(vec2(uTime * 8.0, uSeed * 7.0));',
          '  fl *= 1.0 - 0.55 * step(0.965, hash12(vec2(floor(uTime * 6.0), uSeed)));',
          '  vec3 human = uHuman * (0.04 + fres * 0.95);',
          '  vec3 mech = uMech * (0.05 + fres * 0.8 + grid * 0.45 + pulse * 1.6) + vec3(0.5, 0.92, 1.0) * vFin * 0.7;',
          '  vec3 col = mix(human, mech, vU) * scan + mix(uHuman, uMech, vU) * sweep * 0.16;',
          // 掃描線：下方一小段先只有線框，再填滿；線本身最亮
          '  float band = smoothstep(uScan - 0.14, uScan - 0.01, vL.y);',
          '  col = mix(col, uMech * grid * 1.5, band) + vec3(0.55, 0.95, 1.0) * exp(-pow((vL.y - uScan) * 70.0, 2.0)) * 2.2;',
          // 右眼鏡頭：點亮、轉到正面時閃一下
          '  float ed = length(vL - uEye);',
          '  col += vec3(0.7, 0.97, 1.0) * uEyeGlow * (exp(-pow(ed * 22.0, 2.0)) * 3.0 + exp(-ed * 14.0) * 0.35) * step(0.5, vU);',
          '  float gr = hash12(floor(gl_FragCoord.xy / 2.0) + floor(uTime * 16.0) * vec2(7.0, 13.0));',
          '  col *= 0.62 + gr * 0.76;',
          '  gl_FragColor = vec4(col * fl * uOpacity, 1.0);',
          OUT_GLSL,
          '}',
        ].join('\n'),
        transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false,
      });
      const mesh = new THREE.Mesh(holoPropGeo(M.bust), mat);
      mesh.scale.setScalar(BUST.h); mesh.renderOrder = 2;
      // 暗色實體：像舊看板的剪影一樣擋住背後的光環，也擋住模型背面（否則前後兩面的光疊加，臉會過曝成一團白）
      const shadeMat = new THREE.ShaderMaterial({
        uniforms: Object.assign({ uOpacity: { value: 0.88 } }, shared),
        vertexShader: bustVert,
        fragmentShader: 'uniform float uOpacity; uniform float uScan; varying vec3 vL; void main() { if (vL.y > uScan) discard; gl_FragColor = vec4(0.0025, 0.001, 0.003, uOpacity); }',
        transparent: true, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, fog: false,
      });
      const shade = new THREE.Mesh(mesh.geometry, shadeMat); shade.renderOrder = 1; mesh.add(shade);
      const posA = mesh.geometry.attributes.position.array, norA = mesh.geometry.attributes.normal.array, n = M.bust.n, ptsP = [], ptsN = [];
      for (let i = 0; i < n; i += 9) { ptsP.push(posA[i * 3], posA[i * 3 + 1], posA[i * 3 + 2]); ptsN.push(norA[i * 3], norA[i * 3 + 1], norA[i * 3 + 2]); }
      const ptsGeo = new THREE.BufferGeometry();
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ptsP), 3)); ptsGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(ptsN), 3));
      const ptsMat = new THREE.ShaderMaterial({
        uniforms: Object.assign({ uColor: { value: new THREE.Color(0.45, 0.92, 1.0) }, uPr: { value: 1 } }, shared),
        vertexShader: 'uniform float uScan; uniform float uTime; uniform float uPr; varying float vA; void main() { float d = position.y - uScan; vA = d > 0.0 ? exp(-d / 0.09) : 0.0; vec3 p = position + normal * d * 0.5 + vec3(0.0, d * 0.35 + sin(uTime * 3.0 + position.x * 40.0) * d * 0.1, 0.0); gl_PointSize = 2.4 * uPr; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
        fragmentShader: 'uniform vec3 uColor; varying float vA; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(uColor * vA * 1.6, 1.0); }',
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      });
      const pts = new THREE.Points(ptsGeo, ptsMat); pts.renderOrder = 3; pts.frustumCulled = false; mesh.add(pts);
      const group = new THREE.Group(); group.add(mesh); group.position.set(BUST.x, BUST.y, BUST.z);
      group.visible = false; scene.add(group);
      bust = { group, mesh, mat, shadeMat, shared, pts, ptsMat };
      mat.uniforms.uHuman.value.setRGB(1.0, 0.22, 0.62); mat.uniforms.uMech.value.setRGB(0.25, 0.9, 1.0); // 人：洋紅；機械：青（固定，不跟主題強調色）
      setTimeout(() => syncVisibility(!!(document.body && document.body.classList.contains('in-game'))), 0); // 可能在初始化途中被呼叫：等全部物件建好再同步
    }
    if (!isMobile) {
      if (root.BA && root.BA.holoProps) { buildHoloProps(); buildBust(); }
      else { const s = document.createElement('script'); s.src = 'assets/models/holo-props.js'; s.onload = () => { buildHoloProps(); buildBust(); }; document.head.appendChild(s); }
    }
    // 中央輪播（街景模式）：女體全息拆解完 → 看板＋半身像淡入 → 轉半圈 → 淡出 → 女體組裝；半身像下次出現接著轉（製作人 2026-11-04）。
    // 手機沒有女體與 3D 模型：固定顯示舊看板（含平面頭像）。
    const BUST_SHOW = BUST.period / 2; // 每次顯示半圈的時間（轉速不變）
    const center = { mode: 'figure', t: 0, fade: 0, prev: null, key: '', hasHead: true, turns: 0, crt: 1, scan: 0, tear: 0, glow: 0 };
    // W25c 由遠而近（src/holoApproach.js）：step＝第幾次出現（0～5，偶數女體、奇數半身像）；對局回來接著走，不存檔
    const HA = BA.HOLO_APPROACH;
    const approach = { step: 0, t: 0, round: 0, dist: 0, bustX: BUST.x, bustY: BUST.y };
    const approachAdvance = () => { approach.step = BA.holoApproachNext(approach.step); approach.t = 0; if (approach.step === 0) approach.round++; };
    const staring = () => !!bust && center.mode === 'board' && approach.step === HA.last;
    let heroNoHead = null;
    function placeHero() {
      const on = streetActive(), noHead = on && !!bust, key = on + '|' + noHead + '|' + curTheme;
      if (center.key === key) return;
      center.key = key;
      const b = on ? BOARD : HERO;
      heroMesh.position.set(b.x, b.y, b.z); heroMesh.scale.set(b.w / HERO.w, b.h / HERO.h, 1);
      heroBezel.position.set(b.x, b.y, b.z - 2); heroBezel.scale.set(b.w / HERO.w, b.h / HERO.h, 1);
      heroBezel.visible = !on; boardBack.visible = on; // 街景模式：不規則底板取代工整黑框
      boardBack.position.set(BOARD.x, BOARD.y, BOARD.z - 2); boardBack.scale.set(BOARD.w + 22, BOARD.h + 22, 1);
      boardBackMat.uniforms.uAspect.value = (BOARD.w + 22) / (BOARD.h + 22);
      heroMat.uniforms.uGrain.value = on ? BOARD_GRAIN : 0;
      heroMat.transparent = on; heroMat.depthWrite = !on; heroMat.uniforms.uFade.value = 1; heroMat.uniforms.uCrt.value = 1;
      heroBezel.material.transparent = on; heroBezel.material.depthWrite = !on; heroBezel.material.opacity = 1;
      setTexImage(heroTex, noHead ? (heroNoHead || (heroNoHead = generateHeroCanvas('neon', true))) : generateHeroCanvas(curTheme));
      center.hasHead = !noHead;
      center.mode = on && !holoAd ? 'board' : 'figure'; center.t = 0; center.fade = 0; center.prev = null;
      if (approach.step % 2) approachAdvance(); // 半身像出現到一半被中斷（進對局、換主題）：回來輪到女體
      if (center.mode === 'board') shuffleTiles();
    }
    // 時間軸（t＝這次出現的秒數；S＝顯示半圈的時間）。進場：0～0.7 看板九宮格開機、0.6～2.3 掃描成形、2.3 起鏡頭點亮。離場（S 之後）：撕裂 0.35、掃描退去 0.2～1.1、看板關機 0.9～1.4、1.5 結束。
    const BOARD_GRAIN = 0.55; // 顆粒強度【推測，待試玩】
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    function shuffleTiles() { // 每次出現換一種九宮格開機順序
      const o = heroMat.uniforms.uOrd.value;
      for (let i = 8; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), x = o[i]; o[i] = o[j]; o[j] = x; }
    }
    function centerStage() {
      const t = center.t, S = BUST_SHOW;
      if (!holoAd) { center.crt = clamp01(t / 0.7); center.fade = clamp01(t / 0.25); center.scan = 0; center.tear = 0; center.glow = 0; return; } // 手機：只有看板開機，之後一直顯示
      const d = t - S;
      if (d < 0) {
        center.crt = clamp01(t / 0.7); center.scan = clamp01((t - 0.6) / 1.7) * 1.2; center.tear = 0; center.fade = clamp01(t / 0.25);
      } else {
        center.tear = d < 0.35 ? 1 : 0; center.scan = (1 - clamp01((d - 0.2) / 0.9)) * 1.2; center.crt = 1 - clamp01((d - 0.9) / 0.5); center.fade = clamp01((1.5 - d) / 0.25);
      }
      const ig = t - 2.3, rot = bustRot();
      center.glow = Math.max(ig > 0 ? Math.exp(-ig * 2.2) * 1.4 : 0, Math.pow(Math.max(0, Math.cos(rot)), 60)) * (d < 0 ? 1 : 0);
      if (staring()) { // 最近的一次：鏡頭眼慢慢亮到最強，訊號撕裂更久，掃描才退去
        const r = clamp01((t - (S - 5)) / 5);
        center.glow = d < 0 ? Math.max(ig > 0 ? Math.exp(-ig * 2.2) * 0.4 : 0, r * r * 0.55) : Math.max(0, 0.55 * (1 - d / 0.9)); // 這麼近時鏡頭佔的畫面大，亮度要比遠處低，否則臉會洗白
        if (d >= 0) { center.tear = d < 0.9 ? 1 : 0; center.scan = (1 - clamp01((d - 0.5) / 0.7)) * 1.2; }
      }
    }
    // 轉動不等速：慢轉中兩度放慢像在看四周（速度 0.1～1.9 倍，不倒轉；半圈結束剛好轉滿）
    function bustRot() {
      const u = Math.min(center.t, BUST_SHOW) / BUST_SHOW;
      if (staring()) return center.turns * Math.PI + BA.holoApproachStareYaw(u);
      return (center.turns + u + Math.sin(u * Math.PI * 4) / (Math.PI * 4) * 0.9) * Math.PI;
    }
    function applyCenter() {
      const vis = center.fade > 0;
      setVis(heroGroup, vis); if (bust) setVis(bust.group, vis);
      const reduced = reducedMotion();
      heroMat.uniforms.uFade.value = center.fade; boardBackMat.uniforms.uFade.value = center.fade;
      heroMat.uniforms.uCrt.value = reduced ? 1 : center.crt;
      if (bust) {
        bust.mat.uniforms.uOpacity.value = 0.95 * center.fade; bust.shadeMat.uniforms.uOpacity.value = 0.88 * center.fade;
        bust.mat.uniforms.uEyeGlow.value = reduced ? 0 : center.glow;
        bust.shared.uScan.value = center.scan; bust.shared.uTear.value = reduced ? 0 : center.tear; bust.shared.uGlitch.value = reduced ? 0 : 1;
        bust.pts.visible = !reduced && quality !== 'low' && center.scan < 1.2 && center.scan > 0;
        bust.ptsMat.uniforms.uPr.value = renderer.getPixelRatio();
      }
    }
    // 回傳女體這一幀要不要出現
    function updateCenter(dt) {
      if (!streetMesh.visible) return true;
      if (center.mode === 'board') {
        center.t += dt;
        centerStage();
        if (holoAd && center.t >= BUST_SHOW + 1.5) {
          if (approach.step !== HA.last) center.turns++;
          center.mode = 'figure'; center.t = 0; center.prev = null; center.fade = 0;
          approachAdvance();
        }
      }
      applyCenter();
      updateApproach(dt);
      return center.mode === 'figure';
    }
    function updateApproach(dt) {
      if (!holoAd) return;
      const still = reducedMotion() || !bust; // 半身像還沒載入時輪播不會往前走，先站在原本的位置
      if (center.mode === 'figure') {
        approach.t += dt;
        const d = still ? HA.still.figure : BA.holoApproachDist(approach.step, approach.t / HA.figureSec);
        approach.dist = d; holoAd.place.z = 120 - d; holoAd.group.position.z = 120 - d;
      } else if (bust) {
        const d = still ? HA.still.bust : BA.holoApproachDist(approach.step, center.t / (BUST_SHOW + 1.5));
        const p = BA.holoApproachBust(d);
        approach.dist = d; approach.bustX = p.x; approach.bustY = p.y;
        bust.group.position.x = p.x; bust.group.position.z = 120 - d;
      }
    }
    function afterHolo() { // 女體拆解完（out→in）的那一幀換手
      if (!streetMesh.visible || center.mode !== 'figure' || !holoAd || !bust) return;
      const ph = holoAd.phaseNow();
      if (center.prev === 'out' && ph === 'in') {
        center.mode = 'board'; center.t = 0; shuffleTiles();
        approachAdvance(); center.turns = BA.holoApproachTurns(approach.round, approach.step);
        updateApproach(0);
      }
      center.prev = ph;
    }
    function updateHoloProps(t) {
      if (bust && bust.group.visible) {
        bust.shared.uTime.value = t;
        bust.mesh.rotation.y = bustRot();
        bust.group.position.y = approach.bustY + Math.sin(t * 0.5) * 1;
      }
      holoProps.forEach((p) => {
        p.mats.forEach((m) => { m.uniforms.uTime.value = t; });
        if (p.kind === 'koi') {
          // 8 字游動：位置與朝向（魚頭 +X）
          const a = t * 0.45 + p.h.seed;
          const x = Math.sin(a) * 13, y = Math.sin(a * 2) * 4, z = Math.cos(a) * 3;
          const dx = Math.cos(a) * 13, dy = Math.cos(a * 2) * 8, dz = -Math.sin(a) * 3;
          p.fish.position.set(x, y, z);
          p.fish.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)) * 0.5);
        } else {
          p.pill.rotation.set(0.4, t * 0.6, Math.sin(t * 0.4) * 0.5);
          // 每 9 秒打開一次（0.6 秒張開、停 1.2 秒、0.6 秒合起）
          const c = (t + p.h.seed * 3) % 9;
          const o = c < 0.6 ? c / 0.6 : c < 1.8 ? 1 : c < 2.4 ? 1 - (c - 1.8) / 0.6 : 0;
          const e = o * o * (3 - 2 * o) * 0.22;
          p.a.position.x = e; p.b.position.x = -e;
        }
      });
    }

    // 5.4b 巨型全息廣告（src/holoAd.js；只在 neon 主題＋主選單＋非行動裝置）
    const holoAd = BA.createHoloAd && !isMobile ? BA.createHoloAd(THREE, scene, { renderer }) : null;
    // W25b 街景的車流與行人（src/streetLife.js）：只在街景模式；手機只留少量車
    const life = BA.createStreetLife ? BA.createStreetLife(THREE, scene, isMobile ? { cars: 5, people: 0 } : {}) : null;
    const reducedMotion = () => !!((document.body && document.body.classList.contains('reduced-motion')) || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));

    // 5.5 斜切雨絲（Shader：進入探照燈光錐時增亮）
    const rainCount = 700;
    const rainGeo = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 600;
      const ry = -60 + Math.random() * 220;
      const rz = -480 + Math.random() * 600;
      rainPositions.set([rx, ry, rz, rx, ry - 18, rz + 3], i * 6);
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color() }, uBeamColor: { value: [new THREE.Color(), new THREE.Color()] },
        uOpacity: { value: 0.22 },
        uBeamPos: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uBeamDir: { value: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)] },
        uBeamOn: { value: [0, 0] }, uBeamCos: { value: Math.cos(Math.atan(38 / 125)) }, uBeamLen: { value: 190 },
      },
      vertexShader: [
        'uniform vec3 uBeamPos[2]; uniform vec3 uBeamDir[2]; uniform float uBeamOn[2]; uniform float uBeamCos; uniform float uBeamLen;',
        'varying float vBoost; varying float vFade; varying float vWhich;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  float b0 = 0.0; float b1 = 0.0;',
        '  for (int i = 0; i < 2; i++) {',
        '    vec3 v = wp.xyz - uBeamPos[i];',
        '    float along = dot(v, uBeamDir[i]);',
        '    float c = along / max(length(v), 0.001);',
        '    float inside = step(0.0, along) * step(along, uBeamLen) * smoothstep(uBeamCos - 0.03, uBeamCos + 0.01, c) * (1.0 - along / uBeamLen);',
        '    if (i == 0) b0 = inside * uBeamOn[0]; else b1 = inside * uBeamOn[1];',
        '  }',
        '  vBoost = b0 + b1;',
        '  vWhich = b1 / max(vBoost, 0.0001);',
        '  vec4 mv = viewMatrix * wp;',
        '  vFade = clamp(1.0 - (-mv.z - 60.0) / 700.0, 0.12, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; uniform vec3 uBeamColor[2]; uniform float uOpacity;',
        'varying float vBoost; varying float vFade; varying float vWhich;',
        'void main() {',
        '  vec3 bc = mix(uBeamColor[0], uBeamColor[1], vWhich);',
        '  vec3 col = uColor * (1.0 + vBoost * 1.5) + bc * vBoost * 2.5;',
        '  gl_FragColor = vec4(col, clamp(uOpacity * vFade * (1.0 + vBoost * 3.5), 0.0, 1.0));',
        OUT_GLSL,
        '}',
      ].join('\n'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const rainSystem = new THREE.LineSegments(rainGeo, rainMat);
    rainSystem.frustumCulled = false;
    scene.add(rainSystem);

    // 5.5b 地面雨滴漣漪與撞擊水花系統 (Ground Raindrop Splashes & Ripples)
    const splashCount = 100;
    const splashGeo = new THREE.PlaneGeometry(1, 1);
    splashGeo.rotateX(-Math.PI / 2); // 貼平地面 XZ

    const splashProgressArray = new Float32Array(splashCount);
    const splashBoostArray = new Float32Array(splashCount);
    splashGeo.setAttribute('aProgress', new THREE.InstancedBufferAttribute(splashProgressArray, 1));
    splashGeo.setAttribute('aBoost', new THREE.InstancedBufferAttribute(splashBoostArray, 1));

    const splashMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(pal(curTheme).rain) },
        uOpacity: { value: 0.42 },
      },
      vertexShader: [
        'attribute float aProgress;',
        'attribute float aBoost;',
        'varying vec2 vUv;',
        'varying float vProgress;',
        'varying float vBoost;',
        'void main() {',
        '  vUv = uv;',
        '  vProgress = aProgress;',
        '  vBoost = aBoost;',
        '  float scale = mix(1.8, 11.0, aProgress);',
        '  vec3 pos = position * vec3(scale, 1.0, scale);',
        '  vec4 wp = instanceMatrix * vec4(pos, 1.0);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uOpacity;',
        'varying vec2 vUv;',
        'varying float vProgress;',
        'varying float vBoost;',
        'void main() {',
        '  if (vProgress >= 1.0 || vProgress <= 0.0) discard;',
        '  vec2 p = vUv - 0.5;',
        '  float d = length(p) * 2.0;', // 0..1 從中心到邊緣
        '  if (d > 1.0) discard;',
        // 1. 水面擴散環 (Expanding Circular Ripple)
        '  float ringWidth = 0.07 + 0.08 * (1.0 - vProgress);',
        '  float ring = smoothstep(ringWidth, 0.0, abs(d - 0.88)) * (1.0 - vProgress);',
        // 2. 撞擊核心落點 (Central Impact Spark)
        '  float coreFade = smoothstep(0.35, 0.0, vProgress);',
        '  float core = smoothstep(0.22, 0.0, d) * coreFade * 1.6;',
        // 3. 飛濺微水珠 (Tiny Spray Droplets)
        '  float angle = atan(p.y, p.x);',
        '  float sprayNoise = sin(angle * 3.0 + vProgress * 4.0);',
        '  float spray = smoothstep(0.08, 0.0, abs(d - 0.6 * vProgress)) * step(0.62, sprayNoise) * (1.0 - vProgress);',
        '  float alpha = (ring * 0.9 + core + spray * 0.7) * uOpacity * (1.0 + vBoost * 2.8);',
        '  vec3 col = uColor * (1.0 + vBoost * 2.0);',
        '  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));',
        '}',
      ].join('\n'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    splashMesh.frustumCulled = false;
    splashMesh.renderOrder = -5; // 位於地面 (-7) 之上
    scene.add(splashMesh);

    const splashPool = [];
    const dummyMat4 = new THREE.Matrix4();
    const dummyPos = new THREE.Vector3();
    const dummyQuat = new THREE.Quaternion();
    const dummyScale = new THREE.Vector3(1, 1, 1);

    for (let i = 0; i < splashCount; i++) {
      splashPool.push({
        active: false,
        x: 0,
        z: 0,
        progress: 1.0,
        dur: 0.28,
        boost: 0,
      });
      dummyPos.set(0, -999, 0);
      dummyMat4.compose(dummyPos, dummyQuat, dummyScale);
      splashMesh.setMatrixAt(i, dummyMat4);
    }
    splashMesh.instanceMatrix.needsUpdate = true;

    let nextSplashIdx = 0;
    function spawnSplash(x, z, boost) {
      const sp = splashPool[nextSplashIdx];
      sp.active = true;
      sp.x = x;
      sp.z = z;
      sp.progress = 0.001;
      sp.dur = 0.22 + Math.random() * 0.1;
      sp.boost = boost || 0;
      dummyPos.set(x, -59.8, z);
      dummyMat4.compose(dummyPos, dummyQuat, dummyScale);
      splashMesh.setMatrixAt(nextSplashIdx, dummyMat4);
      nextSplashIdx = (nextSplashIdx + 1) % splashCount;
    }

    // 5.6 3D 穿梭飛車與光軌
    const spinners = [];
    function createSpinner(laneX, y, z, relSpeed, type) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 15), bodyMat));
      const trailMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, relSpeed >= 0 ? -75 : 65),
      ]), trailMat));
      g.position.set(laneX, y, z);
      scene.add(g);
      spinners.push({ group: g, laneX, baseY: y, relSpeed, type, bodyMat, trailMat, seed: Math.random() * 10 });
    }
    createSpinner(-108, 55, -420, 110, 'primary');
    createSpinner(108, 65, -250, 70, 'secondary');
    createSpinner(-180, 230, -100, -195, 'primary');
    createSpinner(175, 245, -320, 120, 'secondary');

    // 5.7 巡邏無人機與探照燈（光錐浮塵改用 3D 噪聲；地面光斑依實際光線方向與地面求交）
    const drones = [];
    let spotlightDecalTex = mkTex(generateSpotlightDecalCanvas(curTheme));
    const searchlightVertexShader = [
      'varying vec3 vNormal;',
      'varying vec3 vViewPosition;',
      'varying vec3 vWorld;',
      'varying float vHeight;',
      'void main() {',
      '  vNormal = normalize(normalMatrix * normal);',
      '  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
      '  vViewPosition = -mvPosition.xyz;',
      '  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;',
      '  vHeight = position.y;',
      '  gl_Position = projectionMatrix * mvPosition;',
      '}',
    ].join('\n');
    const searchlightFragmentShader = [
      'uniform vec3 uColor;',
      'uniform float uTime;',
      'varying vec3 vNormal;',
      'varying vec3 vViewPosition;',
      'varying vec3 vWorld;',
      'varying float vHeight;',
      NOISE_GLSL,
      'void main() {',
      '  float lenFade = clamp(-vHeight / 125.0, 0.0, 1.0);',
      '  float beam = pow(1.0 - lenFade, 1.25);',
      '  float rim = pow(abs(dot(normalize(vViewPosition), normalize(vNormal))), 0.75);',
      '  float n = vnoise3(vWorld * 0.06 + vec3(0.0, uTime * 0.9, uTime * 0.3)) * 0.6 + vnoise3(vWorld * 0.19 + vec3(uTime * 0.35, uTime * 1.3, 0.0)) * 0.4;',
      '  float dust = 0.55 + 0.9 * n;',
      '  float alpha = beam * rim * dust * 0.42;',
      '  gl_FragColor = vec4(uColor, alpha);',
      OUT_GLSL,
      '}',
    ].join('\n');

    function createDrone(baseX, baseY, baseZ, type) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(8, 2.5, 8), new THREE.MeshBasicMaterial({ color: 0x18181c })));
      const rotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([rx, rz]) => {
        const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 6), rotMat);
        rMesh.position.set(rx, 1, rz);
        g.add(rMesh);
      });
      const coneGeo = new THREE.ConeGeometry(38, 125, 24, 1, true);
      coneGeo.translate(0, -62.5, 0);
      const coneMat = new THREE.ShaderMaterial({
        vertexShader: searchlightVertexShader,
        fragmentShader: searchlightFragmentShader,
        uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 } },
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      g.add(coneMesh);
      const haloMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), haloMat);
      haloMesh.position.set(0, -2, 0);
      g.add(haloMesh);
      const spotMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color() },
          uOpacity: { value: 0.8 },
        },
        vertexShader: [
          'varying vec2 vUv;',
          'void main() {',
          '  vUv = uv;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uColor;',
          'uniform float uOpacity;',
          'varying vec2 vUv;',
          'void main() {',
          '  vec2 p = vUv - 0.5;',
          '  float d = length(p) * 2.0;',
          '  if (d > 1.0) discard;',
          // 1. 光斑主體高斯平滑衰減
          '  float spot = exp(-d * d * 3.2);',
          // 2. 邊緣微擾動 (水氣水霧散射)
          '  float angle = atan(p.y, p.x);',
          '  float edgeNoise = sin(angle * 4.0 + uTime * 2.5) * 0.05;',
          '  float edge = smoothstep(0.96 + edgeNoise, 0.25, d);',
          // 3. 潮濕積水路面的聚光核心高光 (Wet Specular Hotspot)
          '  float core = exp(-d * d * 16.0) * 1.5;',
          // 4. AI 巡邏無人機雷達同心環掃描紋 (Concentric Radar Scan Pulse)
          '  float radarWave = fract(d * 3.5 - uTime * 1.0);',
          '  float radarRing = smoothstep(0.08, 0.0, abs(radarWave - 0.5)) * (1.0 - d) * 0.35;',
          '  float totalLight = (spot * edge + core + radarRing) * uOpacity;',
          '  vec3 col = uColor * (1.0 + core * 0.7) + vec3(core * 0.35);',
          '  gl_FragColor = vec4(col, clamp(totalLight, 0.0, 1.0));',
          '}',
        ].join('\n'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spotMesh = new THREE.Mesh(new THREE.PlaneGeometry(45, 45), spotMat);
      spotMesh.rotation.x = -Math.PI / 2;
      spotMesh.position.set(baseX, -59.4, baseZ);
      scene.add(spotMesh);
      g.position.set(baseX, baseY, baseZ);
      scene.add(g);
      drones.push({ group: g, cone: coneMesh, coneMat, spotMesh, spotMat, rotMat, haloMat, baseX, baseY, baseZ, type, phase: Math.random() * Math.PI * 2 });
    }
    createDrone(-105, 48, -310, 'primary');
    createDrone(105, 54, -180, 'secondary');

    // 5.8 前景電纜 / 逃生梯剪影（最近層，視差最大）
    let fgTex = mkTex(generateForegroundCanvas(curTheme));
    const fgMat = new THREE.MeshBasicMaterial({ map: fgTex, transparent: true, depthWrite: false, depthTest: false, fog: false });
    // 只用兩塊幾何覆蓋有內容的區域（上方電纜帶 + 右側逃生梯），避免整片全螢幕透明面的填充成本
    function fgPiece(u0, v0, u1, v1) {
      const W = 260, H = 110;
      const g = new THREE.PlaneGeometry(W * (u1 - u0), H * (v1 - v0));
      g.translate(W * ((u0 + u1) / 2 - 0.5), H * ((v0 + v1) / 2 - 0.5), 0);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      return g;
    }
    const fgMesh = new THREE.Group();
    [[0, 1 - 360 / 868, 1, 1], [1580 / 2048, 0, 1, 1 - 360 / 868]].forEach((r) => {
      const m = new THREE.Mesh(fgPiece(r[0], r[1], r[2], r[3]), fgMat);
      m.renderOrder = 900;
      fgMesh.add(m);
    });
    fgMesh.position.set(0, 15, 10);
    scene.add(fgMesh);

    // 5.9 暗角 + 髒污 + 底片顆粒（貼在相機前；髒污預先烘焙成貼圖，每幀只做取樣）
    function generateGrimeCanvas() {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 320;
      const ctx = cv.getContext('2d');
      const rng = mkRng(4242);
      for (let i = 0; i < 70; i++) {
        const top = rng() < 0.6;
        const x = rng() < 0.5 ? rng() * 140 : (top ? rng() * 512 : 372 + rng() * 140);
        const y = top ? rng() * 90 : rng() * 320;
        const r = 10 + rng() * 46;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(0,0,0,' + (0.05 + rng() * 0.12).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 40; i++) {
        const x = rng() * 512, len = 20 + rng() * 120;
        const g = ctx.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, 'rgba(0,0,0,0.14)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, 1 + rng() * 2.5, len);
      }
      return cv;
    }
    const grimeTex = new THREE.CanvasTexture(generateGrimeCanvas());
    const vignetteMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAspect: { value: width / height }, uStrength: { value: 1 }, uGrain: { value: 0.07 }, uGrime: { value: grimeTex } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uTime; uniform float uAspect; uniform float uStrength; uniform float uGrain; uniform sampler2D uGrime;',
        'varying vec2 vUv;',
        'float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
        'void main() {',
        '  vec2 q = vUv - 0.5; q.x *= uAspect;',
        '  float vig = smoothstep(0.35, 1.05, length(q * vec2(0.82, 1.2)));',
        '  float grime = texture2D(uGrime, vec2(vUv.x, 1.0 - vUv.y)).a;',
        '  float grain = uGrain > 0.0 ? (hash12(vUv * vec2(1280.0, 800.0) + fract(uTime * 13.0) * 100.0) - 0.5) * uGrain : 0.0;',
        '  float a = clamp(vig * 0.7 + grime + 0.04 + grain, 0.0, 0.92) * uStrength;',
        '  gl_FragColor = vec4(0.0, 0.0, 0.0, a);',
        '}',
      ].join('\n'),
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    const vignetteMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), vignetteMat);
    vignetteMesh.position.set(0, 0, -1.2);
    vignetteMesh.renderOrder = 1000;
    vignetteMesh.frustumCulled = false;
    camera.add(vignetteMesh);
    function fitVignette() {
      const hh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.2 * 1.04;
      vignetteMesh.scale.set(hh * camera.aspect, hh, 1);
      vignetteMat.uniforms.uAspect.value = camera.aspect;
    }
    fitVignette();

    // ======================================================================
    // 5.9b 反烏托邦首頁：只留一顆巨大落日（沿用專案初版 c5d06ab 的橫紋落日／光暈畫法，反烏托邦配色）
    //      ＋示波器／無線電波般不規則起伏的地面線＋大量雜訊／靜電／顆粒覆蓋。
    //      以 camera.layers 切換：反烏托邦主選單只畫 layer 1（天空、地面、暗角、落日組），城市其餘物件全部不畫；
    //      對局中、neon 主題完全不受影響（neon 的霧與窗燈照舊）。
    // ======================================================================
    const DYSTO_LAYER = 1;
    function generateSunCanvas() {
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
      const ctx = cv.getContext('2d'), cx = 512, cy = 512, r = 492;
      const grad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
      grad.addColorStop(0, '#f2b824'); grad.addColorStop(0.35, '#d06010'); grad.addColorStop(0.75, '#9e1a06'); grad.addColorStop(1, '#500b02');
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
      // 復古百葉窗橫紋（底部漸進加粗，透明切穿）
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
      for (let i = 0; i < 11; i++) {
        const t = i / 10, y = (cy - r) + (0.44 + Math.pow(t, 1.25) * 0.52) * (2 * r), h = (4.5 + Math.pow(t, 1.6) * 16) * 2;
        ctx.fillRect(0, y, 1024, h);
      }
      ctx.restore();
      return cv;
    }
    function generateSunHaloCanvas() {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d'), g = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
      g.addColorStop(0, 'rgba(242, 184, 36, 0.65)'); g.addColorStop(0.32, 'rgba(224, 120, 24, 0.35)'); g.addColorStop(0.68, 'rgba(158, 26, 6, 0.12)'); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
      return cv;
    }
    const dystoGroup = new THREE.Group();
    dystoGroup.name = 'dystopiaSunset';
    dystoGroup.visible = false;
    scene.add(dystoGroup);
    const SUN_Z = -1120, SUN_R = 330;
    const sunTex = mkTex(generateSunCanvas());
    const sunMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: sunTex }, uTime: { value: 0 }, uShim: { value: 1 }, uSurge: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // 落日：橫紋＋熱氣扭曲（橫向搖晃、橫紋邊緣隨熱氣微抖）＋下緣大氣折射壓扁變寬＋微弱亮度呼吸
      // 地平線（y=-60）在落日貼圖 uv.y ≈ 0.424
      fragmentShader: [
        'uniform sampler2D uMap; uniform float uTime, uShim, uSurge; varying vec2 vUv;',
        'float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }',
        'float vn1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h11(i), h11(i + 1.0), f) * 2.0 - 1.0; }',
        'void main() {',
        '  vec2 uv = vUv;',
        '  float low = smoothstep(0.66, 0.42, uv.y);', // 越近地平線越強
        '  uv.x = 0.5 + (uv.x - 0.5) / (1.0 + 0.045 * low);', // 下緣變寬
        '  uv.y = 0.424 + (uv.y - 0.424) * (1.0 + 0.05 * low);', // 下緣壓扁
        '  float sh = uShim * (1.0 + uSurge * 1.6);',
        '  uv.x += (sin(uv.y * 90.0 + uTime * 2.2) * 0.0016 + vn1(uv.y * 140.0 - uTime * 1.7) * 0.0022) * sh * smoothstep(0.62, 0.3, uv.y);',
        '  uv.y += vn1(uv.x * 24.0 + uTime * 1.3 + floor(uv.y * 40.0) * 3.1) * 0.0018 * sh * low;', // 橫紋邊緣抖動
        '  vec4 c = texture2D(uMap, uv);',
        '  c.rgb *= 0.94 + 0.06 * sin(uTime * 0.7);',
        '  gl_FragColor = c;',
        '}',
      ].join('\n'),
      transparent: true, depthWrite: false, fog: false,
    });
    const sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(SUN_R * 2, SUN_R * 2), sunMat);
    sunMesh.position.set(0, -10, SUN_Z); // 中心略高於地平線（y=-60）→ 半沉落日
    sunMesh.renderOrder = -6;
    dystoGroup.add(sunMesh);
    const sunHaloMat = new THREE.SpriteMaterial({ map: mkTex(generateSunHaloCanvas()), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const sunHalo = new THREE.Sprite(sunHaloMat);
    sunHalo.scale.set(SUN_R * 3.6, SUN_R * 3.6, 1); sunHalo.position.set(0, -10, SUN_Z - 5); sunHalo.renderOrder = -7;
    dystoGroup.add(sunHalo);
    // 示波器地面線：每列一條不規則起伏的折線（多頻正弦＋游走雜訊＋偶發突波），由遠往近緩慢推進
    const WAVE_ROWS = isMobile ? 22 : 40, WAVE_PTS = isMobile ? 160 : 300;
    const wavePos = new Float32Array(WAVE_ROWS * (WAVE_PTS - 1) * 2 * 3), waveRow = new Float32Array(WAVE_ROWS * (WAVE_PTS - 1) * 2);
    for (let r = 0, k = 0; r < WAVE_ROWS; r++) {
      for (let i = 0; i < WAVE_PTS - 1; i++) {
        for (const j of [i, i + 1]) {
          wavePos[k * 3] = -1300 + (j / (WAVE_PTS - 1)) * 2600; wavePos[k * 3 + 1] = 0; wavePos[k * 3 + 2] = 0;
          waveRow[k] = r; k++;
        }
      }
    }
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute('position', new THREE.BufferAttribute(wavePos, 3));
    waveGeo.setAttribute('aRow', new THREE.BufferAttribute(waveRow, 1));
    const waveMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uRows: { value: WAVE_ROWS }, uFogD: { value: 0.0021 }, uFogC: { value: new THREE.Color(PAL.dystopia.fog) }, uAmp: { value: 1 } },
      vertexShader: [
        'uniform float uTime, uRows, uAmp; attribute float aRow; varying float vDepth, vRow, vX, vH;',
        'float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }',
        'float vn1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h11(i), h11(i + 1.0), f) * 2.0 - 1.0; }',
        'void main() {',
        '  float span = 1080.0, z0 = -1110.0;',
        '  float zf = fract(aRow / uRows + uTime * 0.018);', // 由遠往近推進
        '  float z = z0 + zf * zf * span;',
        '  float x = position.x, t = uTime, s = aRow * 7.31;',
        '  float w = sin(x * 0.011 + t * 1.3 + s) * 0.45 + sin(x * 0.027 - t * 2.1 + s * 1.7) * 0.25 + vn1(x * 0.02 + t * 1.6 + s * 3.0) * 0.55',
        '          + vn1(x * 0.09 - t * 3.0 + s) * 0.18;',
        // 偶發突波（像示波器抓到訊號）：位置隨時間游走、每列錯開
        '  float bp = (fract(t * 0.07 + h11(aRow) ) - 0.5) * 1800.0;',
        '  float burst = exp(-pow((x - bp) / 70.0, 2.0)) * sin(x * 0.32 + t * 18.0) * 2.4 * step(0.45, h11(aRow + floor(t * 0.07 + h11(aRow))));',
        '  float h = (w + burst) * (4.0 + (120.0 - z) * 0.014) * uAmp;',
        '  vec4 mv = modelViewMatrix * vec4(x, -59.0 + h, z, 1.0);',
        '  vDepth = -mv.z; vRow = zf; vX = x; vH = abs(burst);',
        '  gl_Position = projectionMatrix * mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform float uFogD; uniform vec3 uFogC; varying float vDepth, vRow, vX, vH;',
        'void main() {',
        '  float f = exp(-pow(uFogD * vDepth * 0.75, 2.0));',
        '  vec3 col = mix(vec3(0.95, 0.42, 0.08), vec3(1.0, 0.78, 0.3), clamp(vH * 0.6, 0.0, 1.0));',
        '  float edge = 1.0 - smoothstep(500.0, 1300.0, abs(vX));',
        '  float a = (0.6 + 0.4 * f) * edge * smoothstep(0.0, 0.08, vRow) * (1.0 - smoothstep(0.93, 1.0, vRow));',
        '  gl_FragColor = vec4(mix(uFogC * 2.0, col * 1.5, f) * a, a);',
        '}',
      ].join('\n'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const waveLines = new THREE.LineSegments(waveGeo, waveMat);
    waveLines.frustumCulled = false; waveLines.renderOrder = -4;
    dystoGroup.add(waveLines);
    // 全畫面雜訊／靜電／顆粒：每像素顆粒＋掃描線＋緩慢下移的亮帶＋偶發橫向靜電撕裂
    const staticMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uAmt: { value: 1 }, uRes: { value: new THREE.Vector2(width, height) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform float uTime, uAmt; uniform vec2 uRes; varying vec2 vUv;',
        'float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
        'void main() {',
        '  vec2 px = floor(vUv * uRes / 1.5);',
        '  float fr = floor(uTime * 24.0);',
        '  float g = h12(px + fr * 17.13);',
        '  float scan = 0.5 + 0.5 * sin(vUv.y * uRes.y * 1.6);',
        '  float band = exp(-pow((fract(vUv.y - uTime * 0.06) - 0.5) * 9.0, 2.0));',
        '  float row = floor(vUv.y * uRes.y / 3.0);',
        '  float tear = step(0.985, h12(vec2(row, fr))) * step(0.5, h12(vec2(fr, 3.0)));',
        '  float lum = mix(g, h12(vec2(px.x * 0.25, row + fr)), tear);',
        '  float a = (0.16 + 0.06 * band + 0.3 * tear) * uAmt + (1.0 - scan) * 0.07;',
        '  vec3 col = vec3(lum) * vec3(1.0, 0.93, 0.85);',
        '  gl_FragColor = vec4(col, clamp(a, 0.0, 0.6));',
        '}',
      ].join('\n'),
      transparent: true, depthTest: false, depthWrite: false, fog: false,
    });
    const staticMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), staticMat);
    staticMesh.frustumCulled = false; staticMesh.renderOrder = 1001;
    dystoGroup.add(staticMesh);
    dystoGroup.traverse((o) => o.layers.set(DYSTO_LAYER));
    // 共用：天空、不透明地面（遮住地平線下的落日）、暗角也畫在落日模式
    [skyMesh, groundMesh, vignetteMesh].forEach((o) => o.layers.enable(DYSTO_LAYER));
    // 海市蜃樓（只在反烏托邦首頁）：場景畫完後把畫面複製成貼圖（FramebufferTexture，已是最終色調），
    // 再用一張全螢幕四邊形重畫：①地平線附近熱氣扭曲（橫向 1–3 px、越往上越弱）②地平線下倒影（上下翻轉、
    // 壓扁、模糊、變淡、像水面/熱浪般漣漪）③細薄地平線熱霾帶＋紅/青色散。熱浪湧動時倒影短暫碎裂再重組。
    // 低畫質：不做色散與漣漪（倒影仍在，單次取樣）；減少動態：扭曲更小、無湧動。對局中/其他主題：完全不跑。
    const mirageScene = new THREE.Scene();
    const mirageCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let mirageTex = null;
    const mirageMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, uTime: { value: 0 }, uHz: { value: 0.42 }, uSun: { value: new THREE.Vector3(0.5, 0.5, 0.3) },
        uAspect: { value: width / height }, uPx: { value: new THREE.Vector2(1 / width, 1 / height) }, uAmp: { value: 2 },
        uSurge: { value: 0 }, uLow: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tScene; uniform float uTime, uHz, uAspect, uAmp, uSurge, uLow; uniform vec3 uSun; uniform vec2 uPx; varying vec2 vUv;',
        'float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
        'float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y) * 2.0 - 1.0; }',
        'vec3 tap(vec2 uv) { return texture2D(tScene, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb; }',
        'void main() {',
        '  vec2 uv = vUv; float dy = uv.y - uHz;',
        '  float sx = (uv.x - uSun.x) * uAspect / max(uSun.z, 0.05);',
        '  float wX = 0.3 + 0.7 * exp(-sx * sx * 0.45);', // 落日附近最強
        '  float wS = dy >= 0.0 ? exp(-dy * 7.0) : exp(dy * 22.0);', // 地平線最強、往上淡出
        '  float n = vn(vec2(uv.x * 7.0, uv.y * 85.0 - uTime * 1.5)) + 0.5 * vn(vec2(uv.x * 17.0 + 3.0, uv.y * 210.0 - uTime * 2.9));',
        '  float sg = uSurge;',
        '  vec2 off = vec2(n * uAmp * (1.0 + sg * 1.4) * wS * wX * uPx.x * 0.7, 0.0);',
        '  vec3 col;',
        '  if (uLow < 0.5) {', // 紅/青色散（隨熱氣、地平線附近）
        '    float ca = uPx.x * (0.8 + 1.6 * sg) * wS * wX;',
        '    col = vec3(tap(uv + off + vec2(ca, 0.0)).r, tap(uv + off).g, tap(uv + off - vec2(ca, 0.0)).b);',
        '  } else col = tap(uv + off);',
        '  if (dy < 0.0) {', // 下方倒影（下蜃景）
        '    float d = -dy;',
        '    vec2 src = vec2(uv.x, uHz + d * 1.7 + 0.003);',
        '    vec3 r;',
        '    if (uLow < 0.5) {',
        '      float rip = vn(vec2(uv.x * 5.0, d * 150.0 - uTime * 2.2)) * 0.7 + vn(vec2(uv.x * 13.0, d * 380.0 - uTime * 3.6)) * 0.3;',
        '      float brk = (h21(vec2(floor(d * 140.0), floor(uTime * 14.0))) - 0.5) * sg * 0.05;', // 湧動：倒影撕裂成橫條
        '      src.x += rip * uPx.x * (1.5 + d * 140.0) * (1.0 + sg * 4.0) + brk;',
        '      src.y += rip * (0.003 + d * 0.06) * (1.0 + sg * 2.0);',
        '      vec2 b = uPx * (1.5 + d * 45.0);',
        '      r = (tap(src) * 2.0 + tap(src + vec2(b.x, b.y)) + tap(src - vec2(b.x, b.y)) + tap(src + vec2(-b.x * 1.5, b.y * 0.5)) + tap(src + vec2(b.x * 1.5, -b.y * 0.5))) / 6.0;',
        '    } else r = tap(src);',
        '    float fade = 1.5 * exp(-d * 5.0) * (1.0 - 0.6 * sg) * smoothstep(0.0, 0.006, d) * smoothstep(0.3, 0.24, d);',
        '    float sunk = smoothstep(0.08, 0.35, r.r - r.b) * smoothstep(1.2, 0.5, abs(sx));', // 只取落日本體（紅＞藍），不倒映整片天光
        '    col += r * vec3(1.1, 0.8, 0.65) * fade * sunk;',
        '  }',
        // 細薄熱霾帶：橫向模糊＋暖色霧，融合天空、倒影與示波線
        '  float hb = exp(-pow(dy / 0.014, 2.0));',
        '  vec3 hz = (tap(uv + vec2(uPx.x * 6.0, 0.0)) + tap(uv - vec2(uPx.x * 6.0, 0.0))) * 0.5;',
        '  col = mix(col, hz, hb * 0.45) + vec3(0.42, 0.17, 0.05) * hb * (0.16 + 0.05 * n) * wX;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}',
      ].join('\n'),
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    const mirageQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mirageMat);
    mirageQuad.frustumCulled = false;
    mirageScene.add(mirageQuad);
    const mirageV = new THREE.Vector3(), mirageDb = new THREE.Vector2();
    let mirageForce = -1, mirageOn = false, mirageSurge = 0;
    // 熱浪湧動：每 4.5–7.5 秒一次、約 1.1 秒（決定性：同一時間點同結果）
    function surgeAt(t) {
      let c = 0, start = 0;
      for (;;) { const len = 4.5 + 3 * ((Math.sin((c + 1) * 91.7) * 43758.5453) % 1 + 1) % 1; if (start + len > t) break; start += len; c++; if (c > 100000) break; }
      const u = (t - start) - 2.0; // 每個週期第 2 秒起湧動
      return u > 0 && u < 1.1 ? Math.pow(Math.sin(Math.PI * u / 1.1), 2) : 0;
    }
    function updateMirage(tSec, reduced, low) {
      const projY = (y, x) => { mirageV.set(x || 0, y, SUN_Z).project(camera); return mirageV; };
      const hz = projY(-60).y * 0.5 + 0.5;
      const c = projY(-10); const cx = c.x * 0.5 + 0.5, cy = c.y * 0.5 + 0.5;
      const rr = Math.abs(projY(-10, SUN_R).x * 0.5 + 0.5 - cx) * camera.aspect;
      const U = mirageMat.uniforms;
      const t = reduced ? tSec * 0.35 : tSec;
      mirageSurge = mirageForce >= 0 ? mirageForce : (reduced ? 0 : surgeAt(tSec % 3600));
      U.uTime.value = t; U.uHz.value = hz; U.uSun.value.set(cx, cy, rr); U.uAspect.value = camera.aspect;
      // 熱氣強度緩慢起伏（兩個不同步的慢正弦）
      const breathe = 0.75 + 0.25 * Math.sin(tSec * 0.41) * Math.sin(tSec * 0.17 + 1.3);
      U.uAmp.value = (reduced ? 0.8 : 2.4 * breathe) * renderer.getPixelRatio();
      U.uSurge.value = mirageSurge; U.uLow.value = low ? 1 : 0;
      sunMat.uniforms.uShim.value = reduced ? 0.4 : breathe;
      sunMat.uniforms.uSurge.value = mirageSurge;
    }
    // 預配置：主題切換／resize 時就依繪圖緩衝大小建好 FramebufferTexture，渲染迴圈內不再配置
    function ensureFbTex(tex, mat) {
      renderer.getDrawingBufferSize(mirageDb);
      const w = Math.floor(mirageDb.x), h = Math.floor(mirageDb.y);
      if (tex && tex.image.width === w && tex.image.height === h) return tex;
      if (tex) tex.dispose();
      tex = new THREE.FramebufferTexture(w, h);
      tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
      mat.uniforms.tScene.value = tex;
      mat.uniforms.uPx.value.set(1 / w, 1 / h);
      return tex;
    }
    function renderMirage() {
      mirageTex = ensureFbTex(mirageTex, mirageMat);
      const w = mirageTex.image.width, h = mirageTex.image.height;
      mirageMat.uniforms.uPx.value.set(1 / w, 1 / h);
      renderer.copyFramebufferToTexture(mirageTex);
      // 只重畫地平線附近的橫帶（下 0.3／上 0.4 之外效果≈0）：軟體繪圖下省約四成填充
      const hz = mirageMat.uniforms.uHz.value, cw = renderer.domElement.clientWidth || width, ch = renderer.domElement.clientHeight || height;
      const y0 = Math.max(0, hz - 0.3), y1 = Math.min(1, hz + 0.4);
      const ac = renderer.autoClear; renderer.autoClear = false;
      renderer.setScissor(0, y0 * ch, cw, (y1 - y0) * ch); renderer.setScissorTest(true);
      renderer.render(mirageScene, mirageCam);
      renderer.setScissorTest(false); renderer.setScissor(0, 0, cw, ch);
      renderer.autoClear = ac;
    }

    // 5.9c 躁動主題專屬：每 10 秒全螢幕割裂色塊錯亂故障（Glitch Post-Processing）
    const glitchScene = new THREE.Scene();
    const glitchCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let glitchTex = null;
    const glitchMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uPx: { value: new THREE.Vector2(1 / width, 1 / height) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tScene; uniform float uTime, uIntensity; uniform vec2 uPx; varying vec2 vUv;',
        'float h21(vec2 p) {',
        '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
        '  p3 += dot(p3, p3.yzx + 33.33);',
        '  return fract((p3.x + p3.y) * p3.z);',
        '}',
        'void main() {',
        '  vec2 uv = vUv;',
        '  float glitch = uIntensity;',
        '  if (glitch <= 0.001) {',
        '    gl_FragColor = texture2D(tScene, uv);',
        '    return;',
        '  }',
        '  float tStep = floor(uTime * 28.0);',
        // 1. 水平切片錯位撕裂 (Horizontal Slice Tearing)
        '  float sliceY = floor(uv.y * 32.0);',
        '  float sliceNoise = h21(vec2(sliceY, tStep));',
        '  if (sliceNoise > 0.64) {',
        '    float shift = (h21(vec2(sliceY, tStep + 1.7)) - 0.5) * 0.14 * glitch;',
        '    uv.x = clamp(uv.x + shift, 0.001, 0.999);',
        '  }',
        '  if (sliceNoise > 0.91) {',
        '    float bigShift = (h21(vec2(sliceY * 2.3, tStep + 5.1)) - 0.5) * 0.28 * glitch;',
        '    uv.x = clamp(uv.x + bigShift, 0.001, 0.999);',
        '  }',
        // 2. 縱向微抖動 (Vertical Jitter)
        '  float vJitter = (h21(vec2(tStep, 7.3)) - 0.5) * 0.02 * glitch;',
        '  uv.y = clamp(uv.y + vJitter, 0.001, 0.999);',
        // 3. RGB 色散分離 (Chromatic Aberration)
        '  float split = (0.012 + 0.02 * h21(vec2(tStep, 3.4))) * glitch;',
        '  float r = texture2D(tScene, clamp(uv + vec2(split, 0.0), vec2(0.001), vec2(0.999))).r;',
        '  float g = texture2D(tScene, uv).g;',
        '  float b = texture2D(tScene, clamp(uv - vec2(split * 1.3, 0.0), vec2(0.001), vec2(0.999))).b;',
        '  vec3 col = vec3(r, g, b);',
        // 4. 割裂色塊錯亂 (Corrupted Color Blocks)
        '  vec2 blockGrid = vec2(12.0, 8.0);',
        '  vec2 blockId = floor(uv * blockGrid);',
        '  float bNoise = h21(blockId + vec2(tStep * 0.35, floor(uTime * 12.0)));',
        '  if (bNoise > 0.92) {',
        '    float subType = h21(blockId * 2.1 + tStep);',
        '    if (subType < 0.33) {',
        '      col = 1.0 - col;',
        '    } else if (subType < 0.67) {',
        '      col = mix(col, vec3(1.0, 0.29, 0.14), 0.8);',
        '    } else {',
        '      col = mix(col, vec3(0.2, 0.82, 0.75), 0.8);',
        '    }',
        '    if (mod(floor(gl_FragCoord.y), 4.0) < 2.0) col *= 0.55;',
        '  }',
        // 5. 雪花雜訊 (Noise Static)
        '  float staticNoise = (h21(uv * 400.0 + tStep) - 0.5) * 0.15 * glitch;',
        '  col += vec3(staticNoise);',
        '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
        '}',
      ].join('\n'),
      transparent: false, depthTest: false, depthWrite: false, fog: false,
    });
    const glitchQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glitchMat);
    glitchQuad.frustumCulled = false;
    glitchScene.add(glitchQuad);

    let glitchForce = -1, curGlitch = 0, calm = false;
    // 10 秒週期：在週期 9.55~10.00 秒觸發（450ms 雙峰抖動）
    function glitchAt(tSec) {
      if (glitchForce >= 0) return glitchForce;
      if (calm) return 0.0; // W8 雙人局：不跑 10 秒一次的全螢幕故障
      const cycle = tSec % 10.0;
      if (cycle < 9.55) return 0.0;
      const u = (cycle - 9.55) / 0.45;
      const env = Math.sin(u * Math.PI);
      const stutter = 0.5 + 0.5 * Math.sin(u * Math.PI * 6.0);
      return Math.min(1.0, env * (0.35 + 0.75 * stutter));
    }
    // 預配置＋預編譯（perf）：原本第一次觸發時才 new FramebufferTexture（Retina 全尺寸）＋編譯 shader，
    // 在 M1 Pro 造成 208ms 長任務。現在主題切到 dystopia／resize 時就配置、compile，並在下一幀以強度 0
    // 實際跑一次 copy＋pass（畫面不變，強度 0 分支＝原樣取樣）讓 GPU 端配置／連結都在觸發前完成。
    let glitchWarm = false, glitchStats = { calls: 0, maxMs: 0, lastMs: 0, allocs: 0, warm: 0 };
    function prepareGlitch() {
      if (curTheme !== 'dystopia') return;
      const before = glitchTex;
      glitchTex = ensureFbTex(glitchTex, glitchMat);
      if (glitchTex !== before) { glitchStats.allocs++; glitchWarm = false; }
      mirageTex = ensureFbTex(mirageTex, mirageMat);
      try { if (renderer.compileAsync) renderer.compileAsync(glitchScene, glitchCam).catch(() => {}); else renderer.compile(glitchScene, glitchCam); } catch (e) { /* 預編譯失敗不影響畫面 */ }
    }
    function renderGlitch(tSec) {
      const warmOnly = curGlitch <= 0.001;
      if (warmOnly && glitchWarm) return;
      const t0 = performance.now();
      if (!glitchTex) prepareGlitch();
      glitchMat.uniforms.uIntensity.value = warmOnly ? 0 : curGlitch;
      glitchMat.uniforms.uTime.value = tSec;
      renderer.copyFramebufferToTexture(glitchTex);
      const ac = renderer.autoClear; renderer.autoClear = false;
      renderer.render(glitchScene, glitchCam);
      renderer.autoClear = ac;
      if (warmOnly) { glitchWarm = true; glitchStats.warm++; return; }
      const ms = performance.now() - t0;
      glitchStats.calls++; glitchStats.lastMs = ms; if (ms > glitchStats.maxMs) glitchStats.maxMs = ms;
    }

    let dystoOn = false;
    function syncDystoHome(inGame, tSec, flickerOn) {
      const on = curTheme === 'dystopia' && !inGame;
      if (on !== dystoOn) { dystoOn = on; dystoGroup.visible = on; camera.layers.set(on ? DYSTO_LAYER : 0); }
      if (!on) return;
      const t = flickerOn ? tSec : 0; // 減少動態／關閉閃爍：靜止顆粒、不推進
      sunMat.uniforms.uTime.value = t;
      waveMat.uniforms.uTime.value = flickerOn ? tSec : tSec * 0.15;
      waveMat.uniforms.uAmp.value = flickerOn ? 1 : 0.5;
      staticMat.uniforms.uTime.value = t;
      staticMat.uniforms.uAmt.value = flickerOn ? 1 : 0.6;
      staticMat.uniforms.uRes.value.set(width, height);
      sunHaloMat.opacity = 0.45 + (flickerOn ? 0.05 * Math.sin(tSec * 0.9) : 0);
      updateMirage(tSec, reducedMotion(), quality === 'low');
    }

    // ======================================================================
    // 5.10 主題色套用（初始化與切換主題共用）
    // ======================================================================
    function applyThemeUniforms(theme) {
      const P = pal(theme);
      skyMat.uniforms.uTop.value.set(P.skyTop);
      skyMat.uniforms.uMid.value.set(P.skyMid);
      skyMat.uniforms.uHorizon.value.set(P.skyHorizon);
      skyMat.uniforms.uGlow.value.set(P.glow);
      skyMat.uniforms.uGlow2.value.set(P.glow2);
      layerMeshes.forEach((m) => {
        m.material.uniforms.uSil.value.set(P.sil);
        m.material.uniforms.uHaze.value.set(P.haze);
      });
      glowMat.uniforms.uGlow.value.set(P.glow);
      mistMeshes.forEach((m) => { m.material.uniforms.uColor.value.set(P.mist); });
      hazeMeshes.forEach((m) => {
        m.material.uniforms.uColor.value.set(P.haze);
        m.material.uniforms.uGlow.value.set(P.glow);
      });
      heroSpillMat.uniforms.uColor.value.set(P.accent);
      heroSpillMat.uniforms.uStrength.value = theme === 'dystopia' ? 0.2 : 0.32;
      groundMat.color.set(theme === 'dystopia' ? '#070604' : '#06040b');
      heroMat.uniforms.uIntensity.value = theme === 'dystopia' ? 1.45 : 1.6;
      const accentHex = theme === 'dystopia' ? 0xf2b824 : 0x00f0ff;
      horizonMat.color.setHex(accentHex);
      trafficMat.color.set(P.winA);
      rainMat.uniforms.uColor.value.setHex(P.rain);
      rainMat.uniforms.uOpacity.value = theme === 'dystopia' ? 0.16 : 0.22;
      splashMat.uniforms.uColor.value.setHex(P.rain);
      splashMat.uniforms.uOpacity.value = theme === 'dystopia' ? 0.25 : 0.42;
      winSets.forEach((s) => { s.mat.emissiveIntensity = theme === 'dystopia' ? 1.4 : 1.9; });
      spinners.forEach((s) => {
        const col = s.type === 'primary' ? P.accent2 : P.accent;
        s.bodyMat.color.set(col);
        s.trailMat.color.set(col);
      });
      drones.forEach((d, i) => {
        const col = d.type === 'primary' ? P.accent2 : P.accent;
        d.rotMat.color.set(col);
        d.haloMat.color.set(col);
        d.coneMat.uniforms.uColor.value.set(col);
        d.spotMat.uniforms.uColor.value.set(col);
        rainMat.uniforms.uBeamColor.value[i].set(col);
      });
      holograms.forEach((h) => h.mat.uniforms.uColor.value.set(P[h.colorKey]));
      holoProps.forEach((p) => p.mats.forEach((m) => m.uniforms.uColor.value.set(P[p.h.colorKey])));
    }
    applyThemeUniforms(curTheme);

    // ======================================================================
    // 6. 動態渲染與更新循環
    // ======================================================================
    let lastTime = performance.now();
    let curTSec = 0;
    let gridOffset = 0;
    let animId = null;
    // cameraParallax：平滑後的實際值；parTarget：updateParallax 傳入的目標（已夾限）
    const cameraParallax = { x: 0, y: 0 };
    const parTarget = { x: 0, y: 0 };
    const PAR_MAX_X = 60;
    let curPulse = 0;
    const tmpV = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();

    function setVis(o, v) { if (o.visible !== v) o.visible = v; }

    // W19：解析度倍率。選單維持原畫質（高 2、低 1.5）；對局中背景被牌桌蓋住又調暗，改用 1 倍（低畫質 0.75），
    // 在 Retina／120Hz 上省下大部分顯示卡負擔（docs/construction/w19-guidance.md）。canvas 的 CSS 大小不變，由瀏覽器放大。
    // W19：對局中才顯示的物件，第一次畫時才編譯繪圖程式、上傳貼圖（實測進對局第一幀 renderFrame 48 ms，programs 9→14）。
    // 選單閒置時先用「對局中」的可見狀態編譯一次（compileAsync 不擋主執行緒），貼圖一併上傳，再恢復選單狀態。
    let prewarmBusy = false, prewarmDone = '';
    function schedulePrewarm() { // 閒置時才做；對局中不做（要在選單先準備好）
      const run = () => { if (!(document.body && document.body.classList.contains('in-game'))) prewarmInGame(); };
      if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 2000 }); else setTimeout(run, 300);
    }
    function prewarmInGame() {
      const key = curTheme + '/' + quality;
      if (prewarmBusy || prewarmDone === key) return Promise.resolve(false);
      prewarmBusy = true;
      // compileAsync 在呼叫當下就同步收集物件、送出編譯，之後只是等完成——呼叫完立刻恢復選單的可見狀態與相機圖層
      syncVisibility(true);
      heroGroup.visible = true; streetMesh.visible = true; if (life) life.group.visible = true; // W25：街景平面只在選單出現、圖又比預熱晚到；先一起編譯，免得之後多編一個程式（下面 syncVisibility 會還原）
      const mask = camera.layers.mask; camera.layers.enableAll(); // 躁動對局用的相機圖層與選單不同：預熱時全部看得到
      const texs = new Set();
      scene.traverseVisible((o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { if (!m) return; Object.values(m).forEach((v) => { if (v && v.isTexture) texs.add(v); }); if (m.uniforms) Object.values(m.uniforms).forEach((u) => { if (u && u.value && u.value.isTexture) texs.add(u.value); }); }); });
      let p;
      // 霓虹＋泛光時對局是畫進後處理的中間畫布（線性色彩空間），程式要照那個目標編譯；
      // 以前選單也看得到最遠層所以自然編好了，W25 街景模式把它藏起來後要在這裡補（否則進對局才多編一個）
      const viaComposer = !!composer && curTheme === 'neon' && quality !== 'low';
      const prevRT = renderer.getRenderTarget();
      if (viaComposer) renderer.setRenderTarget(composer.readBuffer);
      try { p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), Promise.resolve()); } catch (e) { p = Promise.reject(e); }
      if (viaComposer) renderer.setRenderTarget(prevRT);
      camera.layers.mask = mask; syncVisibility(!!(document.body && document.body.classList.contains('in-game')));
      texs.forEach((t) => { try { renderer.initTexture(t); } catch (e) { /* 略 */ } });
      return p.then(() => { prewarmBusy = false; prewarmDone = key; return true; }, () => { prewarmBusy = false; return false; });
    }
    function pixelRatioFor(inGame) {
      const d = window.devicePixelRatio || 1, low = quality === 'low';
      if (low && document.documentElement.classList.contains('phone')) return inGame ? 0.6 : 0.75; // W43b 低階手機：背景本來就是遠景，解析度再降一級
      return inGame ? Math.min(d, low ? 0.75 : 1) : Math.min(d, low ? 1.5 : 2);
    }
    function applyPixelRatio(inGame) {
      const pr = pixelRatioFor(inGame);
      if (renderer.getPixelRatio() === pr) return;
      renderer.setDrawingBufferSize(width, height, pr); // 一次設定尺寸與倍率（setPixelRatio＋setSize 會重新配置兩次）
      if (composer) { if (composer.setPixelRatio) composer.setPixelRatio(pr); composer.setSize(width, height); }
      fitBloom(inGame);
    }
    // W19：對局中發光（霓虹）用一半解析度計算——發光本來就是模糊，看不出差別；Retina／120Hz 上省約 2 ms
    function fitBloom(inGame) {
      if (!bloomPass || !bloomPass.setSize) return;
      const pr = renderer.getPixelRatio(), k = inGame ? 0.5 : 1;
      bloomPass.setSize(Math.max(1, Math.round(width * pr * k)), Math.max(1, Math.round(height * pr * k)));
    }
    function syncVisibility(inGame) {
      const low = quality === 'low';
      setVis(buildingGroup, !inGame);
      spinners.forEach((s) => setVis(s.group, !inGame));
      drones.forEach((d) => { setVis(d.group, !inGame); setVis(d.spotMesh, !inGame && !low); });
      setVis(hologramGroup, !inGame && !low);
      setVis(trafficGroup, !inGame && !low);
      setVis(heroGroup, !inGame);
      setVis(heroSpill, !low);
      setVis(fgMesh, !inGame);
      // 繪景層：對局時只留最遠層（調暗）；低畫質真的少一層（不再被每幀覆寫）
      setVis(layer1Mesh, true);
      layer1Mesh.material.uniforms.uOpacity.value = inGame ? 0.42 : 1.0;
      setVis(layer2Mesh, !inGame);
      setVis(layer3Mesh, !inGame);
      setVis(layer4Mesh, !inGame && !low);
      hazeMeshes.forEach((m, i) => setVis(m, !inGame && !low && (!isMobile || i === 0)));
      // 街面薄霧：低畫質 / 行動裝置只留中間一片
      mistMeshes.forEach((m, i) => setVis(m, !inGame && ((!low && !isMobile) || i === 1)));
      glowMat.uniforms.uStrength.value = inGame ? 0.14 : 0.32;
      skyMat.uniforms.uDim.value = inGame ? 0.7 : 1.0;
      skyMat.uniforms.uClouds.value = low ? 0 : 1;
      // 對局時保留 CSS #floor，關閉 three.js 地格與地平線，避免雙重網格閃爍
      setVis(floorMesh, !inGame);
      setVis(horizonLine, !inGame);
      groundSheenMat.opacity = inGame ? 0.15 : 0.45;
      vignetteMat.uniforms.uStrength.value = inGame ? 0.5 : 0.7;
      const fl = flickerAllowed() ? 1 : 0;
      winUniforms.uWinFlicker.value = fl;
      layerMeshes.forEach((m) => { m.material.uniforms.uFlicker.value = fl; });
      heroMat.uniforms.uGlitch.value = low ? 0.3 : 1.0;
      // W25 街景模式（只在選單）：顯示預算街景，關掉被它取代的城市元件
      const st = streetActive() && !inGame;
      setVis(streetMesh, st);
      if (life) life.setVisible(st);
      placeHero();
      if (bust && !st) setVis(bust.group, false);
      // 全息人像：街景模式站在街道中央的地面上（街景地面 y 0、離鏡頭約 320 m、高約 95 m）；否則回原位
      if (holoAd && holoAd.place) {
        const P = holoAd.place, H0 = HOLO_AD_HOME || (HOLO_AD_HOME = { x: P.x, z: P.z, ground: P.ground });
        const x = st ? -4 : H0.x, z = st ? -200 : H0.z, gy = st ? 0 : H0.ground;
        P.x = x; P.z = z; holoAd.group.position.set(x, gy, z); holoAd.group.scale.setScalar(st ? 0.35 : 1);
        if (st) updateApproach(0); // 上面的 z 是沒有進度時的位置；在街景要立刻回到目前的距離
      }
      if (st) {
        [buildingGroup, floorMesh, horizonLine, groundMesh, groundSheen, glowMesh, skyMesh, heroSpill].concat(layerMeshes, hazeMeshes, mistMeshes).forEach((o) => setVis(o, false));
        applyCenter();
      }
    }

    const themeCanvases = {};
    let paused = false; // 靜謐主題啟用時暫停城市場景（不渲染、不耗 GPU）
    function renderFrame(now) {
      animId = requestAnimationFrame(renderFrame);
      if (document.hidden || paused) return;
      frameBody(now);
    }
    // 一幀的完整更新＋繪製。暫停中要截圖（開場遠景切場景）時也走這裡：只呼叫 drawNow 的話，
    // 跟著主題切換的物件（躁動的太陽、故障雜訊）要等下一幀才更新，截到的會是上一個主題
    function frameBody(now) {

      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const tSec = now * 0.001;
      curTSec = tSec;
      curGlitch = glitchAt(tSec);

      if (curPulse > 0.005) curPulse *= 0.88;
      else curPulse = 0;

      // 6.1 地板流動
      const V_Z = 135;
      const tileLen = 1600 / 28;
      gridOffset += (V_Z * dt) / tileLen;
      gridTex.offset.y = gridOffset % 1;
      const inGame = typeof document !== 'undefined' && document.body && document.body.classList.contains('in-game');
      groundStreakTex.offset.y = (gridOffset * 0.7) % 1;
      groundSheenMat.uniforms.uTime.value = tSec;
      groundSheenMat.uniforms.uOpacity.value = inGame ? 0.18 : (curTheme === 'dystopia' ? 0.35 : 0.52);
      marqueeTex.offset.x = (marqueeTex.offset.x + dt * 0.1) % 1;

      applyPixelRatio(inGame);
      syncVisibility(inGame);
      const flickerOn = flickerAllowed();
      syncDystoHome(inGame, tSec, flickerOn && !reducedMotion());

      // Shader 時間
      skyMat.uniforms.uTime.value = tSec;
      layerMeshes.forEach((m) => { m.material.uniforms.uTime.value = tSec; });
      hazeMeshes.forEach((m) => { m.material.uniforms.uTime.value = tSec; });
      mistMeshes.forEach((m) => { m.material.uniforms.uTime.value = tSec; });
      heroMat.uniforms.uTime.value = tSec; boardBackMat.uniforms.uTime.value = tSec;
      heroMat.uniforms.uPulse.value = curPulse;
      winUniforms.uWinTime.value = tSec;
      vignetteMat.uniforms.uTime.value = tSec;
      vignetteMat.uniforms.uGrain.value = flickerOn ? 0.07 : 0.0;

      // 6.3 兩側巨構迎面奔流
      if (!inGame) {
        buildings.forEach((b) => {
          b.root.position.z += V_Z * dt;
          if (b.root.position.z > 160) {
            b.root.position.z -= 740;
            b.root.position.x = b.side === 'left' ? -175 - Math.random() * 95 : 185 + Math.random() * 130;
            // 繞回時只在自己那一側的圖組內輪替 → 左右絕不同時出現同一款設計
            if (b.screenMesh) {
              const set = b.side === 'left' ? LEFT_SET : RIGHT_SET;
              b.billboardIdx = set[(set.indexOf(b.billboardIdx) + 1) % set.length];
              b.screenMesh.material.map = billboardTexPool[b.billboardIdx];
              b.screenMesh.material.needsUpdate = true;
            }
          }
          if (b.screenMesh) b.screenMesh.material.color.setScalar(0.55 + curPulse * 0.15);
        });
        const wBase = curTheme === 'dystopia' ? 1.4 : 1.9;
        winSets.forEach((s) => { s.mat.emissiveIntensity = wBase * (1.0 + curPulse * 0.25); });

        // 店招：正常 / 故障閃爍 / 電流嗡嗡 / 熄燈
        if (flickerOn) {
          signs.forEach((sg) => {
            if (sg.mode === 'flicker') {
              const ph = (tSec + sg.seed) % (4 + (sg.seed % 3));
              const burst = ph < 0.7;
              sg.mat.color.setScalar(burst ? (Math.random() < 0.45 ? 0.08 : sg.base) : sg.base);
            } else if (sg.mode === 'buzz') {
              sg.mat.color.setScalar(sg.base * (0.86 + 0.14 * Math.sin(tSec * 50 + sg.seed)));
            }
          });
        }

        holograms.forEach((h) => {
          h.mesh.position.y = h.baseY + Math.sin(tSec * 1.6 + h.seed) * 3;
          h.mesh.rotation.y = h.baseRotY + Math.sin(tSec * 1.1 + h.seed) * 0.18;
          h.mat.uniforms.uTime.value = tSec;
          h.mat.uniforms.uOpacity.value = 0.8 * (1.0 + curPulse * 0.2);
        });
        updateHoloProps(tSec);

        const tPos = trafficGeo.attributes.position.array;
        for (let i = 0; i < trafficCount; i++) {
          const idx = i * 6;
          const spd = trafficSpeeds[i] * dt;
          tPos[idx + 0] += spd;
          tPos[idx + 3] += spd;
          if (spd > 0 && tPos[idx + 0] > 600) { tPos[idx + 0] = -600; tPos[idx + 3] = -585; }
          else if (spd < 0 && tPos[idx + 0] < -600) { tPos[idx + 0] = 600; tPos[idx + 3] = 585; }
        }
        trafficGeo.attributes.position.needsUpdate = true;
      }

      // 6.4 雨絲
      const pos = rainGeo.attributes.position.array;
      const dy = 440 * dt;
      const dz = (V_Z * 0.3) * dt;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        pos[idx + 1] -= dy;
        pos[idx + 4] -= dy;
        pos[idx + 2] += dz;
        pos[idx + 5] += dz;
        if (pos[idx + 1] < -60) {
          if (!reducedMotion()) {
            const hitX = pos[idx + 0];
            const hitZ = pos[idx + 2];
            // 只在相機近中景視野內生成地面漣漪與水花
            if (hitX > -250 && hitX < 250 && hitZ > -320 && hitZ < 140) {
              let boost = 0;
              for (let b = 0; b < 2; b++) {
                if (rainMat.uniforms.uBeamOn.value[b] > 0.5) {
                  const bp = rainMat.uniforms.uBeamPos.value[b];
                  const dist2 = (hitX - bp.x) * (hitX - bp.x) + (hitZ - bp.z) * (hitZ - bp.z);
                  if (dist2 < 4900) boost = Math.max(boost, 1.0 - Math.sqrt(dist2) / 70);
                }
              }
              spawnSplash(hitX, hitZ, boost);
            }
          }
          const rx = (Math.random() - 0.5) * 600;
          const ry = 140 + Math.random() * 60;
          const rz = -460 + Math.random() * 560;
          pos[idx + 0] = rx; pos[idx + 1] = ry; pos[idx + 2] = rz;
          pos[idx + 3] = rx; pos[idx + 4] = ry - 18; pos[idx + 5] = rz + 3;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;

      // 6.4b 更新地面漣漪與撞擊水花
      let hasActiveSplash = false;
      const progArr = splashGeo.attributes.aProgress.array;
      const bstArr = splashGeo.attributes.aBoost.array;
      for (let i = 0; i < splashCount; i++) {
        const sp = splashPool[i];
        if (sp.active) {
          sp.progress += dt / sp.dur;
          if (sp.progress >= 1.0) {
            sp.active = false;
            sp.progress = 1.0;
            dummyPos.set(0, -999, 0);
            dummyMat4.compose(dummyPos, dummyQuat, dummyScale);
            splashMesh.setMatrixAt(i, dummyMat4);
          }
          progArr[i] = sp.progress;
          bstArr[i] = sp.boost;
          hasActiveSplash = true;
        } else {
          progArr[i] = 1.0;
          bstArr[i] = 0.0;
        }
      }
      if (hasActiveSplash) {
        splashGeo.attributes.aProgress.needsUpdate = true;
        splashGeo.attributes.aBoost.needsUpdate = true;
        splashMesh.instanceMatrix.needsUpdate = true;
      }

      // 6.5 飛車 / 無人機
      if (!inGame) {
        spinners.forEach((s) => {
          s.group.position.z += (V_Z + s.relSpeed) * dt;
          s.group.position.y = s.baseY + Math.sin(now * 0.003 + s.seed) * 3;
          if (s.relSpeed >= 0 && s.group.position.z > 180) s.group.position.z = -580;
          else if (s.relSpeed < 0 && s.group.position.z < -600) s.group.position.z = 160;
        });

        drones.forEach((d, i) => {
          d.group.position.z += V_Z * dt;
          if (d.group.position.z > 160) d.group.position.z -= 740;
          d.phase += dt * 0.85;
          d.group.position.x = d.baseX + Math.sin(d.phase * 0.7) * 6;
          d.group.position.y = d.baseY + Math.cos(d.phase * 1.2) * 4;
          // 柔和掃動，探照燈絕不越過中央打牌區
          d.cone.rotation.z = Math.sin(d.phase * 0.8) * 0.28;
          d.cone.rotation.x = 0.22 + Math.cos(d.phase * 0.6) * 0.22;
          d.coneMat.uniforms.uTime.value = tSec;
          // 光錐實際方向（本地 -Y 經旋轉）→ 與地面 y=-59.4 求交，修正先前 z 方向相反的問題
          d.group.updateMatrixWorld(true);
          tmpDir.set(0, -1, 0).transformDirection(d.cone.matrixWorld);
          d.group.getWorldPosition(tmpV);
          const down = Math.max(0.2, -tmpDir.y);
          const tHit = (tmpV.y + 59.4) / down;
          d.spotMesh.position.x = tmpV.x + tmpDir.x * tHit;
          d.spotMesh.position.z = tmpV.z + tmpDir.z * tHit;
          // 斜射時光斑沿射向拉長
          d.spotMesh.scale.set(1, 1 / down, 1);
          d.spotMesh.rotation.z = -Math.atan2(tmpDir.x, -tmpDir.z);
          d.spotMat.uniforms.uTime.value = tSec;
          d.spotMat.uniforms.uOpacity.value = 0.82 * Math.min(1, 125 / tHit);
          rainMat.uniforms.uBeamPos.value[i].copy(tmpV);
          rainMat.uniforms.uBeamDir.value[i].copy(tmpDir);
          rainMat.uniforms.uBeamOn.value[i] = 1;
        });

        const beaconBlink = Math.sin(now * 0.006) > 0;
        buildingGroup.traverse((child) => {
          if (child.userData && child.userData.isBeacon) child.visible = beaconBlink;
        });
      } else {
        rainMat.uniforms.uBeamOn.value[0] = 0;
        rainMat.uniforms.uBeamOn.value[1] = 0;
      }

      const figureOn = updateCenter(dt);
      if (life) life.update(dt, { low: quality === 'low', reduced: reducedMotion() });
      if (holoAd) holoAd.update(dt, tSec, { active: curTheme === 'neon' && !inGame && figureOn, low: quality === 'low', reduced: reducedMotion(), pulse: curPulse, fog: scene.fog, camera });
      afterHolo();

      // 6.8 攝影機視差：平滑跟隨（lerp）＋ 夾限 ±60。相機真的平移（注視點跟著平移 85%），
      // 繪景層不再手動位移 → 由真實透視產生正確視差：越遠移動越少、越近移動越多。
      const k = 1 - Math.exp(-dt * 2.5);
      cameraParallax.x += (parTarget.x - cameraParallax.x) * k;
      cameraParallax.y += (parTarget.y - cameraParallax.y) * k;
      if (streetMesh.visible) {
        // W25b 街景模式：鏡頭固定在算圖的位置（高 15、x 0），晃動只轉視角；一移動位置，即時的人車就和背景對不上（腳浮到招牌上）
        camera.position.set(0, 15, 120);
        camera.lookAt(cameraParallax.x * 0.85, 15, -450);
      } else {
        camera.position.x = cameraParallax.x;
        camera.position.y = 15 + cameraParallax.y * 0.6;
        camera.lookAt(cameraParallax.x * 0.85, 15 + cameraParallax.y * 0.3, -450);
      }

      // 對局中也做故障後處理（PM：反烏托邦的招牌干擾）。原本 200ms 長任務來自第一次觸發時才配置全尺寸
      // FramebufferTexture＋編譯 shader；現已改為主題切換／resize 時預配置、預編譯並預熱（見 prepareGlitch）。
      drawNow(true);
    }
    function drawNow(allowGlitch) {
      const useBloom = curTheme === 'neon' && quality !== 'low';
      if (composer && useBloom) {
        if (bloomPass) {
          // W25 街景模式：預算街景的招牌已經有光暈，泛光調弱、門檻調高，免得糊成一團
          const st = streetMesh.visible;
          bloomPass.strength = (st ? 0.38 : 0.85) * (1.0 + curPulse * 0.3);
          bloomPass.threshold = st ? 0.82 : 0.6;
        }
        composer.render();
      } else {
        renderer.render(scene, camera);
        mirageOn = dystoOn;
        if (dystoOn) renderMirage();
        if (allowGlitch !== false && curTheme === 'dystopia' && !reducedMotion()) renderGlitch(curTSec);
      }
    }

    animId = requestAnimationFrame(renderFrame);

    // ======================================================================
    // 7. API 介面
    // ======================================================================
    schedulePrewarm();
    const api = {
      setTheme: function (theme) {
        schedulePrewarm();
        curTheme = theme === 'dystopia' ? 'dystopia' : 'neon';
        scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;
        // 各主題的程式繪製圖只畫一次（重畫招牌字每次要 50～70 ms，開場遠景切場景時會卡）；看板主圖會被 placeHero 換掉，不快取
        const C = themeCanvases[curTheme] || (themeCanvases[curTheme] = {
          layers: layerTex.map((t, i) => generateLayerCanvas(i, curTheme)),
          boards: Array.from({ length: 8 }, (_, i) => generateBillboardCanvas(curTheme, i)),
          signsV: SIGN_SPECS_V.map((sp) => generateSignCanvas(sp.word, true, pal(curTheme).signs[sp.col], sp.dead)),
          signsH: SIGN_SPECS_H.map((sp) => generateSignCanvas(sp.word, false, pal(curTheme).signs[sp.col], sp.dead)),
          facades: winSets.map((s) => generateFacade(curTheme, s.seed)),
          grid: generateGridCanvas(curTheme), streak: generateGroundReflectionCanvas(curTheme), spot: generateSpotlightDecalCanvas(curTheme),
          marquee: generateMarqueeCanvas(curTheme), fg: generateForegroundCanvas(curTheme),
        });
        layerTex.forEach((t, i) => setTexCached(t, C.layers[i]));
        setTexImage(heroTex, generateHeroCanvas(curTheme));
        for (let i = 0; i < 8; i++) setTexCached(billboardTexPool[i], C.boards[i]);
        SIGN_SPECS_V.forEach((sp, i) => setTexCached(signTexV[i], C.signsV[i]));
        SIGN_SPECS_H.forEach((sp, i) => setTexCached(signTexH[i], C.signsH[i]));
        winSets.forEach((s, i) => { setTexCached(s.baseTex, C.facades[i].base); setTexCached(s.maskTex, C.facades[i].mask); });
        setTexCached(gridTex, C.grid);
        setTexCached(groundStreakTex, C.streak);
        setTexCached(spotlightDecalTex, C.spot);
        setTexCached(marqueeTex, C.marquee);
        setTexCached(fgTex, C.fg);
        center.key = ''; // 上面畫回了有頭像的看板，讓 placeHero 重新決定
        applyNeonBaked(); // W25：霓虹換回 Blender 分層圖與外牆（要在程式版重畫之後）
        applyThemeUniforms(curTheme);
        prepareGlitch();
      },
      setPaused: function (on) { const was = paused; paused = !!on; canvas.style.display = paused ? 'none' : ''; if (was && !paused && !document.hidden) { try { frameBody(performance.now()); } catch (e) { /* 下一幀會畫 */ } } }, // 恢復時立刻畫一幀，不露出暫停前的舊畫面
      _holo: holoAd,
      _life: life,
      _center: function () { return { street: streetMesh.visible, bustReady: !!bust, mode: center.mode, t: center.t, fade: center.fade, period: BUST.period, show: BUST_SHOW, holoVis: !!holoAd && holoAd.group.visible, heroVis: heroGroup.visible, bustVis: !!bust && bust.group.visible, posterHasHead: center.hasHead, heroX: heroMesh.position.x, heroZ: heroMesh.position.z, bustX: bust ? bust.group.position.x : null, bustZ: bust ? bust.group.position.z : null, rot: bust ? bustRot() : 0, crt: center.crt, scan: center.scan, tear: center.tear, cam: camera.position.toArray().map((v) => +v.toFixed(3)), grain: heroMat.uniforms.uGrain.value, roughBack: boardBack.visible, bezelVis: heroBezel.visible, tileOrder: heroMat.uniforms.uOrd.value.slice(), tilesOn: center.crt >= 1 ? 9 : heroMat.uniforms.uOrd.value.filter((n) => center.crt > n / 9 * 0.72).length, step: approach.step, round: approach.round, dist: approach.dist, figZ: holoAd ? holoAd.group.position.z : null, bustY: bust ? bust.group.position.y : null, staring: staring(), glow: center.glow }; }, // W25 測試用
      _approachSet: function (step) { approach.step = step; approach.t = 0; }, // W25c 測試用
      _centerSeek: function (t) { center.t = t; centerStage(); },
      _mirage: {
        state: function () { return { on: mirageOn && dystoOn, surge: +mirageSurge.toFixed(3), amp: +mirageMat.uniforms.uAmp.value.toFixed(3), low: mirageMat.uniforms.uLow.value === 1, hz: +mirageMat.uniforms.uHz.value.toFixed(4), tex: mirageTex ? [mirageTex.image.width, mirageTex.image.height] : null }; },
        force: function (v) { mirageForce = typeof v === 'number' ? v : -1; },
        surgeAt: surgeAt,
      },
      _glitch: {
        state: function () { return { on: curTheme === 'dystopia' && !reducedMotion(), intensity: +curGlitch.toFixed(3), cycle: +(curTSec % 10.0).toFixed(2), tex: glitchTex ? [glitchTex.image.width, glitchTex.image.height] : null, warm: glitchWarm, calm: calm }; },
        stats: function () { return Object.assign({}, glitchStats); },
        force: function (v) { glitchForce = typeof v === 'number' ? v : -1; },
        trigger: function (ms) {
          glitchForce = 1.0;
          setTimeout(() => { glitchForce = -1; }, ms || 450);
        },
      },
      prewarm: function () { return prewarmInGame(); },
      _info: function () { return { programs: renderer.info.programs ? renderer.info.programs.length : -1, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, warm: prewarmDone }; }, // W19 測試／調查用
      _dysto: function () { return { on: dystoOn, layer: camera.layers.mask, sun: dystoGroup.visible, rows: WAVE_ROWS, fog: scene.fog ? +scene.fog.density.toFixed(5) : 0, fogColor: scene.fog ? scene.fog.color.getHexString() : '' }; },
      // 主題切換轉場用：立即重畫一幀並讀回像素（不需 preserveDrawingBuffer；同一呼叫內讀取）
      snapshot: function () { return BA.readbackFrame ? BA.readbackFrame(renderer, () => frameBody(performance.now())) : null; },
      // W8 雙人局：關掉雨絲與 10 秒一次的全螢幕故障（與 setQuality('low') 一起用，關閉招牌／窗戶閃爍）
      setCalm: function (on) { calm = !!on; rainSystem.visible = !calm; },
      setQuality: function (q) {
        schedulePrewarm();
        quality = q === 'low' ? 'low' : 'high';
        const inGame = document.body && document.body.classList.contains('in-game');
        applyPixelRatio(!!inGame); syncVisibility(!!inGame);
        prepareGlitch();
      },
      updateParallax: function (sway, tilt) {
        // sway 為 CSS 鏡頭擺動（度），選單待機約 ±2.2，對局 shift 可達 ±26 → 夾限避免 ±910 的暴衝
        const tx = (sway || 0) * 14;
        const pk = streetActive() ? 0.15 : 1; // 街景模式只轉視角，幅度縮小（畫面左右留的邊有限）
        parTarget.x = Math.max(-PAR_MAX_X, Math.min(PAR_MAX_X, tx)) * pk;
        const ty = ((typeof tilt === 'number' ? tilt : 15) - 15) * 1.2;
        parTarget.y = Math.max(-30, Math.min(30, ty));
      },
      pulse: function (val) {
        curPulse = Math.max(curPulse, typeof val === 'number' ? Math.max(0, Math.min(1, val)) : 1.0);
      },
      resize: function (w, h) {
        width = w || canvas.clientWidth || window.innerWidth;
        height = h || canvas.clientHeight || window.innerHeight;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        const ig = !!(document.body && document.body.classList.contains('in-game'));
        renderer.setDrawingBufferSize(width, height, pixelRatioFor(ig)); // W19：直接用目前狀態的倍率，只配置一次（canvas 的 CSS 大小由頁面決定）
        if (composer) composer.setSize(width, height);
        fitBloom(!!(document.body && document.body.classList.contains('in-game')));
        fitVignette();
        prepareGlitch();
      },
      _splash: {
        count: function () { return splashCount; },
        active: function () { return splashPool.filter((s) => s.active).length; },
        spawn: function (x, z, b) { spawnSplash(x || 0, z || 0, b || 0); },
      },
      destroy: function () {
        if (animId) cancelAnimationFrame(animId);
        if (holoAd) holoAd.dispose();
        if (life) life.dispose();
        if (composer) composer.dispose();
        if (mirageTex) mirageTex.dispose();
        mirageMat.dispose(); mirageQuad.geometry.dispose();
        if (glitchTex) glitchTex.dispose();
        glitchMat.dispose(); glitchQuad.geometry.dispose();
        splashGeo.dispose(); splashMat.dispose(); splashMesh.dispose();
        groundSheenMat.dispose();
        drones.forEach((d) => d.spotMat.dispose());
        renderer.dispose();
      },
    };
    // 開場遠景的奇點等待時呼叫：兩個主題各換一次、編譯選單畫面的程式、畫一幀（上傳貼圖），霓虹的全息也先組好。
    // 之後切主題只剩換貼圖參照與上傳，不再編譯著色器。回傳 Promise；做完會換回原本的主題
    let warmAll = null;
    function compileMenu() {
      const viaComposer = !!composer && curTheme === 'neon' && quality !== 'low';
      const prevRT = renderer.getRenderTarget(), hv = holoAd ? holoAd.group.visible : false;
      if (holoAd && holoAd.isReady()) holoAd.group.visible = curTheme === 'neon';
      if (viaComposer) renderer.setRenderTarget(composer.readBuffer);
      let p;
      try { p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), Promise.resolve()); } catch (e) { p = Promise.resolve(); }
      if (viaComposer) renderer.setRenderTarget(prevRT);
      if (holoAd) holoAd.group.visible = hv;
      return p.catch(() => {});
    }
    api.warmThemes = function () {
      if (warmAll) return warmAll;
      const orig = curTheme, other = orig === 'neon' ? 'dystopia' : 'neon', order = [other, orig, other, orig]; // 繞兩圈：有些程式（招牌精靈、熱浪）要換過一次主題才會用到另一種輸出目標
      const tick = () => new Promise((r) => setTimeout(r, 0));
      warmAll = (async () => {
        for (const t of order) {
          api.setTheme(t); await tick();
          if (t === 'neon' && holoAd) await holoAd.warm(quality === 'low');
          await compileMenu(); await tick();
          frameBody(performance.now()); await tick();
        }
        return true;
      })().catch(() => false);
      return warmAll;
    };
    // 主題切換轉場用的非同步版：畫一幀、讀回不擋主執行緒
    api.snapshotAsync = function () { return BA.readbackFrameAsync ? BA.readbackFrameAsync(renderer, () => frameBody(performance.now())) : Promise.resolve(api.snapshot()); };
    return api;
  }

  BA.createBg3D = createBg3D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
